import { getAccessToken } from "@/lib/auth";

export type AdminAccount = {
    profile: {
        name: string;
        email: string;
    };
};

async function requestAdminAccount(
    signal: AbortSignal,
    update?: { name: string }
){
    const base = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
    if(!base) throw new Error("Account information in unavailable.");

    const token = await getAccessToken();
    if(!token) throw new Error("Your session is expired. Please sign in again.");

    const response = await fetch(`${base}/api/admin/account`, {
        method: update ? "PATCH" : "GET",
        body: update ? JSON.stringify(update) : undefined,
        headers: {
            ...(update ? { "Content-Type": "application/json" } : {}),
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
        },
        signal,
        cache: "no-store",
    });

    if(response.status === 401){
        throw new Error("Your session is expired. Please sign in again.");
    }
    if(response.status === 403){
        throw new Error("Only admin can access the profile.");
    }
    if(!response.ok){
        throw new Error("Couldn't save or load your account. Please try again.");
    }

    return response;
}

export async function fetchAdminAccount(signal: AbortSignal){
    const response = await requestAdminAccount(signal);
    const result = await response.json();
    const profile = result?.profile;

    if(
        typeof profile?.name !== "string" ||
        typeof profile?.email !== "string"
    ){
        throw new Error("We received incomplete account information.");
    }

    return { profile } as AdminAccount;
}

export async function saveAdminName(name: string){
    const controller = new AbortController();
    try{
        const response = await requestAdminAccount(controller.signal, { name });
        const result = await response.json();
        if(result?.name !== name) throw new Error("Couldn't confirm the saved name.");
        return name;
    }finally{
        controller.abort();
    }
}