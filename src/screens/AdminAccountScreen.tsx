import Notice from "@/components/ui/Notice";
import { AdminTabBar } from "@/components/navigation/AdminTabBar";
import { AdminScreenHeader } from "@/components/navigation/AdminScreenHeader";
import { ChangePasswordForm } from "@/features/account/ChangePasswordForm";
import { requestEmailChange } from "@/features/account/email";
import { SecurityForm, securityStyles } from "@/features/account/SecurityForm";
import {
    fetchAdminAccount,
    saveAdminName,
    type AdminAccount,
} from "@/features/admin-account/api";
import { fonts, palette, radius } from "@/constants/theme";
import { signOut } from "@/lib/auth";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function AdminAccountScreen() {
    const [data, setData] = useState<AdminAccount | null>(null);
    const [loading, setLoading] = useState(true);
    const [attempt, setAttempt] = useState(0);
    const [error, setError] = useState("");
    const [draftName, setDraftName] = useState<string | null>(null);
    const [nameError, setNameError] = useState("");
    const [savingName, setSavingName] = useState(false);
    const savingNameRef = useRef(false);

    const [emailDraft, setEmailDraft] = useState<string | null>(null);
    const [emailPassword, setEmailPassword] = useState("");
    const [emailError, setEmailError] = useState("");
    const [emailBusy, setEmailBusy] = useState(false);
    const [emailMessage, setEmailMessage] = useState("");
    const sendingEmail = useRef(false);

    const [showPassword, setShowPassword] = useState(false);
    const [passwordBusy, setPasswordBusy] = useState(false);
    const [passwordSaved, setPasswordSaved] = useState(false);
    const [signOutError, setSignOutError] = useState("");
    const [signingOut, setSigningOut] = useState(false);

    useEffect(() => {
        let active = true;
        const controller = new AbortController();

        fetchAdminAccount(controller.signal)
        .then((account) => {
            if (active) {
            setData(account);
            setError("");
            }
        })
        .catch((cause) => {
            if (active) {
            setError(
                cause instanceof Error
                ? cause.message
                : "We couldn’t load your profile. Please try again.",
            );
            }
        })
        .finally(() => {
            if (active) setLoading(false);
        });

        return () => {
        active = false;
        controller.abort();
        };
    }, [attempt]);

    async function saveName() {
        const name = draftName?.trim() ?? "";
        if (!name) {
        setNameError("Enter your display name.");
        return;
        }
        if (savingNameRef.current) return;

        savingNameRef.current = true;
        setSavingName(true);
        setNameError("");

        try {
        const savedName = await saveAdminName(name);
        setData((current) =>
            current
            ? { ...current, profile: { ...current.profile, name: savedName } }
            : current,
        );
        setDraftName(null);
        } catch (cause) {
        setNameError(
            cause instanceof Error
            ? cause.message
            : "Couldn’t save your name. Please try again.",
        );
        } finally {
        savingNameRef.current = false;
        setSavingName(false);
        }
    }

    async function saveEmail() {
        if (!data || emailDraft === null || sendingEmail.current) return;

        sendingEmail.current = true;
        setEmailBusy(true);
        setEmailError("");
        setEmailMessage("");

        try {
            const result = await requestEmailChange(data.profile.email, emailDraft, emailPassword);
            setEmailDraft(null);
            setEmailPassword("");

            if (result.confirmed) {
                setData((current) =>
                current
                    ? {
                        ...current,
                        profile: { ...current.profile, email: result.email },
                    }
                    : current,
                );
                setEmailMessage("Your sign-in email has been updated.");
            } else {
                setEmailMessage(
                "Check your inboxes for confirmation instructions before using the new email.",
                );
            }
            } catch (cause) {
            setEmailError(
                cause instanceof Error
                ? cause.message
                : "Couldn’t request the email change.",
            );
            } finally {
            sendingEmail.current = false;
            setEmailBusy(false);
            }
        }

    async function handleSignOut() {
        if (signingOut) return;
        setSigningOut(true);
        setSignOutError("");

        try {
            await signOut();
            } catch {
            setSignOutError("We couldn’t sign you out. Please try again.");
            } finally {
            setSigningOut(false);
            }
        }

    const busy = savingName || emailBusy || passwordBusy || signingOut;

    return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.screen}>
        <StatusBar style="dark" />
        <KeyboardAvoidingView
            style={styles.fill}
            behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
            <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.content}
            refreshControl={
                <RefreshControl
                refreshing={loading && data !== null}
                onRefresh={() => {
                    if (!busy && draftName === null && emailDraft === null) {
                    setLoading(true);
                    setAttempt((value) => value + 1);
                    }
                }}
                enabled={!busy && draftName === null && emailDraft === null}
                />
            }
            >
            <AdminScreenHeader title="Profile" />

            {loading && !data ? (
                <View style={styles.state}>
                <ActivityIndicator color={palette.primary} />
                <Text style={styles.body}>Loading your profile…</Text>
                </View>
            ) : null}

            {error ? (
                <View style={styles.state}>
                <Notice tone="error" message={error} />
                <Action
                    label="Try again"
                    disabled={busy}
                    onPress={() => {
                    setLoading(true);
                    setAttempt((value) => value + 1);
                    }}
                />
                </View>
            ) : null}

            {data ? (
                <>
                <View style={styles.card}>
                    <Text style={styles.name}>{data.profile.name}</Text>
                    <Text selectable style={styles.body}>
                    {data.profile.email}
                    </Text>
                </View>

                {draftName === null ? (
                    <Action
                    label="Edit profile"
                    disabled={busy}
                    onPress={() => {
                        setNameError("");
                        setDraftName(data.profile.name);
                    }}
                    />
                ) : (
                    <View style={styles.card}>
                    <Text style={styles.label}>Name</Text>
                    <TextInput
                        accessibilityLabel="Name"
                        style={styles.input}
                        value={draftName}
                        onChangeText={setDraftName}
                        maxLength={120}
                        editable={!savingName}
                        autoCapitalize="words"
                    />
                    {nameError ? (
                        <Notice tone="error" message={nameError} />
                    ) : null}
                    <Action
                        label={savingName ? "Saving…" : "Save changes"}
                        disabled={savingName}
                        onPress={saveName}
                    />
                    <Action
                        label="Cancel"
                        disabled={savingName}
                        onPress={() => setDraftName(null)}
                    />
                    </View>
                )}

                <Text accessibilityRole="header" style={styles.sectionTitle}>
                    Security
                </Text>

                <Action
                    label="Change email"
                    disabled={busy || draftName !== null}
                    onPress={() => {
                    setEmailError("");
                    setEmailMessage("");
                    setEmailDraft((current) => (current === null ? "" : null));
                    }}
                />

                {emailDraft !== null ? (
                    <SecurityForm
                    busy={emailBusy}
                    error={emailError}
                    onSubmit={saveEmail}
                    onCancel={() => { setEmailDraft(null); setEmailPassword(""); }}
                    submitLabel={emailBusy ? "Sending…" : "Request email change"}
                    description="Enter your new sign-in email. Check your inboxes for confirmation instructions."
                    >
                    <View style={securityStyles.field}>
                        <Text style={securityStyles.label}>New sign-in email</Text>
                        <TextInput
                        accessibilityLabel="New sign-in email"
                        style={securityStyles.input}
                        value={emailDraft}
                        onChangeText={setEmailDraft}
                        autoCapitalize="none"
                        keyboardType="email-address"
                        autoCorrect={false}
                        editable={!emailBusy}
                        />
                    </View>
                    <View style={securityStyles.field}>
                      <Text style={securityStyles.label}>Current password</Text>
                      <TextInput accessibilityLabel="Current password" style={securityStyles.input}
                        value={emailPassword} onChangeText={setEmailPassword} secureTextEntry autoCapitalize="none"
                        autoComplete="current-password" editable={!emailBusy} />
                    </View>
                    </SecurityForm>
                ) : null}

                {emailMessage ? (
                    <Notice tone="success" message={emailMessage} />
                ) : null}

                <View style={styles.spaced}>
                    <Action
                    label={showPassword ? "Cancel password change" : "Change password"}
                    disabled={busy || draftName !== null || emailDraft !== null}
                    onPress={() => setShowPassword((value) => !value)}
                    />
                    {showPassword ? (
                    <ChangePasswordForm
                        onBusyChange={setPasswordBusy}
                        onClose={(success) => {
                        setShowPassword(false);
                        setPasswordSaved(!!success);
                        }}
                    />
                    ) : null}
                </View>

                {passwordSaved ? (
                    <Notice tone="success" message={"Your password has been changed."} />
                ) : null}
                </>
            ) : null}

                {signOutError ? (
                    <Notice tone="error" message={signOutError} />
                ) : null}

                <View style={styles.spaced}>
                    <Action
                    label={signingOut ? "Signing out…" : "Sign out"}
                    disabled={busy}
                    onPress={handleSignOut}
                    />
                </View>
            </ScrollView>
        </KeyboardAvoidingView>

        <AdminTabBar active="profile" />
        </SafeAreaView>
    );
}

function Action({
    label,
    disabled = false,
    onPress,
    }: {
    label: string;
    disabled?: boolean;
    onPress: () => void;
    }) {
    return (
        <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
            styles.action,
            (pressed || disabled) && styles.pressed,
        ]}
        >
        <Text style={styles.actionText}>{label}</Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: palette.canvas },
    fill: { flex: 1 },
    content: {
        flexGrow: 1,
        width: "100%",
        maxWidth: 600,
        alignSelf: "center",
        paddingHorizontal: 16,
        paddingBottom: 20,
        gap: 12,
    },
    card: {
        padding: 16,
        backgroundColor: palette.surface,
        borderWidth: 1,
        borderColor: palette.border,
        borderRadius: radius.card,
        gap: 8,
    },
    name: { fontFamily: fonts.semibold, fontSize: 18, color: palette.text },
    body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: palette.textSecondary },
    label: { fontFamily: fonts.semibold, fontSize: 14, color: palette.text },
    input: {
        minHeight: 48,
        borderWidth: 1,
        borderColor: palette.borderInput,
        paddingHorizontal: 14,
        borderRadius: radius.pill,
        backgroundColor: palette.surfaceMuted,
        color: palette.text,
        fontFamily: fonts.regular,
        },
    sectionTitle: { marginTop: 12, fontFamily: fonts.semibold, fontSize: 16, color: palette.text },
    action: {
        minHeight: 48,
        paddingHorizontal: 16,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: palette.border,
        backgroundColor: palette.surface,
        alignItems: "center",
        justifyContent: "center",
    },
    actionText: { fontFamily: fonts.semibold, fontSize: 14, color: palette.text },
    state: { padding: 16, gap: 12, alignItems: "center" },
    spaced: { marginTop: 8, gap: 10 },
    pressed: { opacity: 0.7 },
});