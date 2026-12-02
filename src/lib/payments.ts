import { decode } from "base64-arraybuffer";
import * as ImagePicker from "expo-image-picker";

import { api } from "./api";
import { supabase } from "./supabase";

type PaymentSubmissionResponse = {
    submissionId: string;
    status: string;
};

// Kept after a failed attempt so a retry does not upload the receipt again.
// "uncertain" means a request got no clear answer and may have been saved.
let pending: {key: string; path: string; uncertain: boolean} | null = null;

export async function submitPayment(
    input: {
        billId: string;
        amount: number;
        referenceNumber: string;
        paymentDate: string;
    },
    receipt: ImagePicker.ImagePickerAsset,
){
    if(!supabase){
        throw new Error("supabase is not configured.");
    }

    if(!receipt.base64){
        throw new Error("Choose a screenshot first.");
    }

    const { data, error: sessionError } = await supabase.auth.getSession();
    if(sessionError) throw sessionError;

    const user = data.session?.user;
    if(!user) throw new Error("Please sign in again.");

    const key = `${user.id}/${input.billId}/${receipt.uri}`;
    const bucket = supabase.storage.from("payment_reference");

    if(pending?.key !== key){
        const { data: uploadFile, error: uploadError} = await bucket
            .upload(`${user.id}/${Date.now()}.jpg`, decode(receipt.base64), {
                contentType: "image/jpeg",
                upsert: false,
            });
        if(uploadError) throw uploadError;
        pending = {key, path: uploadFile.path, uncertain: false};
    }
    const attempt = pending;

    try {
        const result = await api<PaymentSubmissionResponse>("/api/payment-submissions", {
            method: "POST",
            body: JSON.stringify({
                ...input,
                receiptPath: attempt.path,
            }),
        });
        pending = null;
        return result;
    } catch(cause){
        const status = (cause as {status?: number}).status;
        if(status !== 400 && status !== 409){
            attempt.uncertain = true;
        } else if(!attempt.uncertain){
            pending = null;
            // Best effort: storage rules may not allow deleting.
            await bucket.remove([attempt.path]).catch(() => {});
        }
        throw cause;
    }
}
