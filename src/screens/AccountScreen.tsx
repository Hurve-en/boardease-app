import LogoMark from "@/components/auth/LogoMark";
import { TenantTabBar } from "@/components/navigation/TenantTabBar";
import { fonts, palette, radius } from "@/constants/theme";
import { AccountSessionError, fetchAccount, saveProfileName, saveProfilePhone } from "@/features/account/api";
import { ChangePasswordForm } from "@/features/account/ChangePasswordForm";
import { requestEmailChange } from "@/features/account/email";
import { ownerContacts, type TenantAccount } from "@/features/account/model";
import { SecurityForm, securityStyles } from "@/features/account/SecurityForm";
import { HistoryIcon } from "@/features/billing-history/HistoryIcon";
import { initials } from "@/features/billing-history/model";
import {
  historyColors as c,
  historyFonts as f,
} from "@/features/billing-history/theme";
import { signOut } from "@/lib/auth";
import {
  Inter_400Regular,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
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

export default function AccountScreen() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_700Bold,
  });
  const [data, setData] = useState<TenantAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [sessionExpired, setSessionExpired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showContacts, setShowContacts] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [draftName, setDraftName] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState("");
  const saving = useRef(false);
  const [emailDraft, setEmailDraft] = useState<string | null>(null);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [requestedEmail, setRequestedEmail] = useState("");
  const sendingEmail = useRef(false);
  const signingOut = useRef(false);
  const [draftPhone, setDraftPhone] = useState<string | null>(null);
  const [savingPhone, setSavingPhone] = useState(false);
  const [phoneError, setPhoneError] = useState("");
  const phoneSaving = useRef(false);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    fetchAccount(controller.signal)
      .then((account) => {
        if (active && !controller.signal.aborted) {
          setData(account);
          setSessionExpired(false);
        }
      })
      .catch((err) => {
        if (!active) return;
        setData(null);
        setShowContacts(false);
        setShowPassword(false);
        setSessionExpired(err instanceof AccountSessionError);
        setLoadError(
          controller.signal.aborted
            ? "The request took too long. Please try again."
            : err instanceof Error &&
                err.message !== "Network request failed" &&
                err.message !== "Failed to fetch"
              ? err.message
              : "We couldn’t load your account. Check your connection and try again.",
        );
      })
      .finally(() => {
        clearTimeout(timeout);
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt]);

  async function saveName() {
    const name = draftName?.trim();
    if (!name) { setNameError("Enter your display name."); return; }
    if (saving.current) return;
    saving.current = true;
    setSavingName(true);
    setNameError("");
    try {
      const saved = await saveProfileName(name);
      setData(account => account && {...account, profile: {...account.profile, name: saved}});
      setDraftName(null);
    } catch (error) {
      setNameError(error instanceof AccountSessionError ? error.message : "Couldn’t save your display name. Please try again.");
    } finally {
      saving.current = false;
      setSavingName(false);
    }
  }

  async function savePhone() {
    const phone = draftPhone?.trim() ?? "";
    const digits = phone.replace(/\D/g, "");

    if (!/^\+?[0-9 ()-]+$/.test(phone) || digits.length < 7 || digits.length > 15) {
      setPhoneError("Enter a valid phone number.");
      return;
    }
    if (phoneSaving.current) return;

    phoneSaving.current = true;
    setSavingPhone(true);
    setPhoneError("");

    try {
      const savedPhone = await saveProfilePhone(phone);
      setData(account =>
        account
          ? { ...account, profile: { ...account.profile, phone: savedPhone }}
          : account,
      );
      setDraftPhone(null);
    } catch (error) {
      setPhoneError(
        error instanceof Error
          ? error.message
          : "Couldn’t save your phone number. Please try again.",
      );
    } finally {
      phoneSaving.current = false;
      setSavingPhone(false);
    }
  }

  async function submitEmail() {
    if (!data || emailDraft === null || sendingEmail.current) return;
    sendingEmail.current = true;
    setEmailBusy(true);
    setEmailError("");
    try {
      const { email, confirmed } = await requestEmailChange(data.profile.email, emailDraft);
      setEmailDraft(null);
      setRequestedEmail(email);
      if (confirmed) setAttempt(value => value + 1);
    } catch (error) {
      setEmailError(error instanceof Error ? error.message : "Couldn’t request the email change.");
    } finally {
      sendingEmail.current = false;
      setEmailBusy(false);
    }
  }

  async function handleSignOut() {
    if (signingOut.current || passwordBusy || sendingEmail.current) return;
    signingOut.current = true;
    setBusy(true);
    setActionError("");
    try {
      await signOut();
    } catch {
      setActionError("We couldn’t sign you out. Please try again.");
    } finally {
      signingOut.current = false;
      setBusy(false);
    }
  }
  async function openContact(url: string) {
    setActionError("");
    try {
      await Linking.openURL(url);
    } catch {
      setActionError(
        "We couldn’t open a phone or email app. Use the owner’s contact details shown below.",
      );
    }
  }
  function refresh() {
    if (!loading && !passwordBusy && !busy && draftName === null && draftPhone === null && emailDraft === null) {
      setLoading(true);
      setLoadError("");
      setAttempt((value) => value + 1);
    }
  }
  const contacts = ownerContacts(data?.owner ?? null);
  const avatar = data ? initials(data.profile.name) : "";
  const disabled = busy || passwordBusy || savingName || savingPhone || emailBusy || draftName !== null || draftPhone !== null;

  if (!fontsLoaded && !fontError)
    return (
      <SafeAreaView style={styles.screen}>
        <ActivityIndicator
          style={styles.loading}
          color={c.brown}
          accessibilityLabel="Loading account"
        />
      </SafeAreaView>
    );

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.screen}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        style={styles.loading}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={loading && data !== null}
              onRefresh={refresh}
              enabled={!disabled && draftName === null && emailDraft === null}
              tintColor={c.brown}
            />
          }
        >
          <View style={styles.header}>
            <LogoMark size={28} />
            <Text style={styles.brand}>BoardEase</Text>
            <View style={styles.headerAvatar} accessible={false}>
              <Text style={styles.headerInitials}>{avatar}</Text>
            </View>
          </View>
          <Text accessibilityRole="header" style={styles.title}>
            Account
          </Text>
          <Text style={styles.subtitle}>
            Profile, boarding house, and security
          </Text>
          {loading && !data ? (
            <View style={styles.state}>
              <ActivityIndicator
                color={c.brown}
                accessibilityLabel="Loading account information"
              />
              <Text style={styles.body}>Loading your account…</Text>
            </View>
          ) : null}
          {loadError ? (
            <View style={styles.state}>
              <Text accessibilityRole="alert" style={styles.body}>
                {loadError}
              </Text>
              <Action
                label={sessionExpired ? "Sign in again" : "Try again"}
                disabled={disabled}
                onPress={sessionExpired ? handleSignOut : refresh}
              />
            </View>
          ) : null}
          {data ? (
            <>
              <View style={styles.profileCard}>
                <View style={styles.avatar} accessible={false}>
                  <Text style={styles.avatarText}>{avatar}</Text>
                </View>
                <View style={styles.profileText}>
                  <Text style={styles.profileName}>{data.profile.name}</Text>
                  <Text selectable style={styles.body}>
                    {data.profile.email}
                  </Text>
                </View>
              </View>
              <View style={styles.phoneSection}>
                <Text style={styles.cardTitle}>Phone number</Text>

                {draftPhone === null ? (
                  <>
                    <Text style={styles.body}>
                      {data.profile.phone ?? "No phone number added"}
                    </Text>
                    <Action
                      label="Edit phone number"
                      disabled={disabled || loading || showPassword || emailDraft !== null}
                      onPress={() => {
                        setPhoneError("");
                        setDraftPhone(data.profile.phone ?? "");
                      }}
                    />
                  </>
                ) : (
                  <View style={styles.phoneForm}>
                    <TextInput
                      accessibilityLabel="Phone number"
                      style={styles.nameInput}
                      value={draftPhone}
                      onChangeText={setDraftPhone}
                      maxLength={20}
                      editable={!savingPhone}
                      keyboardType="phone-pad"
                      autoComplete="tel"
                    />
                    {phoneError ? (
                      <Text accessibilityRole="alert" style={styles.actionError}>
                        {phoneError}
                      </Text>
                    ) : null}
                    <Action
                      label={savingPhone ? "Saving…" : "Save phone number"}
                      disabled={savingPhone}
                      onPress={savePhone}
                    />
                    <Action
                      label="Cancel"
                      disabled={savingPhone}
                      onPress={() => {
                        setDraftPhone(null);
                        setPhoneError("");
                      }}
                    />
                  </View>
                )}
              </View>
              {draftName === null ? (
                <Action label="Edit account" disabled={disabled || loading || showPassword || emailDraft !== null} onPress={() => {
                  setNameError("");
                  setDraftName(data.profile.name);
                }} />
              ) : (
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Display name</Text>
                  <TextInput accessibilityLabel="Display name" style={styles.nameInput}
                    value={draftName} onChangeText={setDraftName} maxLength={120}
                    editable={!savingName} autoCapitalize="words" />
                  {nameError ? <Text accessibilityRole="alert" style={styles.actionError}>{nameError}</Text> : null}
                  <Action label={savingName ? "Saving…" : "Save changes"} disabled={savingName} onPress={saveName} />
                  <Action label="Cancel" disabled={savingName} onPress={() => setDraftName(null)} />
                </View>
              )}
              <Text accessibilityRole="header" style={styles.sectionTitle}>
                Your boarding house
              </Text>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>
                  {data.tenancy?.boardingHouseName ??
                    "Boarding-house name unavailable"}
                </Text>
                <Text style={styles.body}>
                  {data.tenancy
                    ? data.tenancy.roomNumber
                      ? `Room ${data.tenancy.roomNumber}`
                      : "No room assigned yet"
                    : "Your account isn’t linked to a tenant record yet. Please contact your owner."}
                </Text>
                <Text style={styles.body}>
                  {data.owner?.name
                    ? `${data.owner.name}, boarding-house owner`
                    : "Owner information unavailable"}
                </Text>
              </View>
              <View style={styles.contactAction}>
                <Action
                  label="Contact owner"
                  disabled={disabled}
                  onPress={() => {
                    setShowContacts((value) => !value);
                    setActionError("");
                  }}
                  expanded={showContacts}
                />
              </View>
              {showContacts ? (
                <View style={styles.contactDetails}>
                  {contacts.length ? (
                    <>
                      {data.owner?.phone ? (
                        <Text selectable style={styles.body}>
                          {data.owner.phone}
                        </Text>
                      ) : null}
                      {data.owner?.email ? (
                        <Text selectable style={styles.body}>
                          {data.owner.email}
                        </Text>
                      ) : null}
                      {contacts.map((contact) => (
                        <Action
                          key={contact.label}
                          label={contact.label}
                          onPress={() => openContact(contact.url)}
                          disabled={disabled}
                        />
                      ))}
                    </>
                  ) : (
                    <Text style={styles.body}>
                      Your owner hasn’t provided contact details yet.
                    </Text>
                  )}
                </View>
              ) : null}
            </>
          ) : null}
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            Security
          </Text>
          {data && (
            <Action label="Change email" chevron expanded={emailDraft !== null}
              disabled={disabled || loading || showPassword || draftName !== null || draftPhone !== null}
              onPress={() => { setEmailError(""); setEmailDraft(value => value === null ? "" : null); }} />
          )}
          {data && emailDraft !== null && (
            <SecurityForm busy={emailBusy} error={emailError} onSubmit={submitEmail}
              onCancel={() => setEmailDraft(null)} submitLabel={emailBusy ? "Sending…" : "Request email change"}
              description="Enter your new sign-in email. Check your inboxes for confirmation instructions.">
              <View style={securityStyles.field}>
                <Text style={securityStyles.label}>New sign-in email</Text>
                <TextInput accessibilityLabel="New sign-in email" style={securityStyles.input}
                  value={emailDraft} onChangeText={setEmailDraft} autoCapitalize="none"
                  keyboardType="email-address" autoCorrect={false} editable={!emailBusy} />
              </View>
            </SecurityForm>
          )}
          {data && requestedEmail && emailDraft === null ? (
            <Text accessibilityRole="alert" style={styles.success}>
              {data.profile.email.toLowerCase() === requestedEmail
                ? "Your sign-in email has been updated."
                : "Check your inboxes for confirmation instructions, then refresh Account."}
            </Text>
          ) : null}
          <View style={styles.securityRow}>
            <Action
              label="Change password"
              chevron
              disabled={disabled || sessionExpired || loading || draftName !== null || draftPhone !== null || emailDraft !== null}
              expanded={showPassword}
              onPress={() => {
                setShowPassword((value) => !value);
                setPasswordSaved(false);
              }}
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
            <Text accessibilityRole="alert" style={styles.success}>
              Your password has been changed.
            </Text>
          ) : null}
          {actionError ? (
            <Text accessibilityRole="alert" style={styles.actionError}>
              {actionError}
            </Text>
          ) : null}
          <View style={styles.signOut}>
            <Action
              label={busy ? "Signing out…" : "Sign out"}
              disabled={disabled}
              onPress={handleSignOut}
            />
          </View>
          {Platform.OS === "web" && data ? (
            <Pressable
              accessibilityRole="button"
              disabled={disabled || loading || draftName !== null || draftPhone !== null || emailDraft !== null}
              onPress={refresh}
              style={styles.refresh}
            >
              <Text style={styles.refreshText}>
                {loading ? "Refreshing…" : "Refresh account"}
              </Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
      <TenantTabBar active="account" />
    </SafeAreaView>
  );
}

function Action({
  label,
  onPress,
  disabled = false,
  chevron = false,
  expanded,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  chevron?: boolean;
  expanded?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{
        disabled,
        ...(expanded === undefined ? {} : { expanded }),
      }}
      aria-expanded={expanded}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        (pressed || disabled) && styles.pressed,
      ]}
    >
      <Text style={[styles.actionText, chevron && styles.rowLabel]}>
        {label}
      </Text>
      {chevron ? <HistoryIcon name="right" /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  loading: { flex: 1 },
  content: {
    flexGrow: 1,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  header: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  brand: { fontFamily: fonts.bold, fontSize: 17, letterSpacing: -0.3, color: palette.text },
  headerAvatar: {
    marginLeft: "auto",
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    backgroundColor: c.beige,
    alignItems: "center",
    justifyContent: "center",
  },
  headerInitials: { fontFamily: fonts.semibold, fontSize: 12, color: palette.primary },
  title: { fontFamily: fonts.semibold, fontSize: 22, letterSpacing: -0.4, color: c.text, marginTop: 14 },
  subtitle: {
    fontFamily: f.regular,
    fontSize: 13,
    color: c.muted,
    marginTop: 2,
  },
  profileCard: {
    minHeight: 80,
    padding: 14,
    marginTop: 14,
    marginBottom: 8,
    backgroundColor: c.white,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: radius.card,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  phoneSection: {
    marginTop: 12,
    padding: 14,
    backgroundColor: c.white,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: radius.card,
    gap: 10,
  },
  phoneForm: {
    gap: 10,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: c.beige,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontFamily: f.bold, fontSize: 13, color: c.brown },
  nameInput: { minHeight: 44, borderWidth: 1, borderColor: "transparent", borderRadius: radius.pill, paddingHorizontal: 16, color: c.text, fontFamily: fonts.regular, backgroundColor: palette.surfaceMuted },
  profileText: { flex: 1, gap: 4 },
  profileName: { fontFamily: fonts.semibold, fontSize: 16, color: c.text },
  card: {
    padding: 14,
    backgroundColor: c.white,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: radius.card,
    gap: 6,
  },
  cardTitle: { fontFamily: fonts.semibold, fontSize: 15, color: c.text },
  body: {
    fontFamily: f.regular,
    fontSize: 13,
    color: c.muted,
    lineHeight: 20,
    flexShrink: 1,
  },
  securityRow: { marginTop: 12 },
  sectionTitle: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: c.text,
    marginTop: 20,
    marginBottom: 8,
  },
  action: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: c.white,
    minHeight: 44,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  actionText: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: palette.text,
    flexShrink: 1,
  },
  rowLabel: { flex: 1, color: c.text },
  contactAction: { marginTop: 14 },
  contactDetails: {
    padding: 14,
    marginTop: 10,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.white,
    gap: 16,
  },
  signOut: { marginTop: 18 },
  state: { marginTop: 24, padding: 16, gap: 16 },
  success: {
    marginTop: 12,
    padding: 12,
    backgroundColor: palette.successSurface,
    borderRadius: radius.card,
    fontFamily: fonts.regular,
    fontSize: 13,
    color: palette.success,
  },
  actionError: {
    marginTop: 12,
    padding: 12,
    borderRadius: radius.card,
    backgroundColor: palette.dangerSurface,
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: palette.danger,
  },
  refresh: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
  },
  refreshText: { fontFamily: f.regular, fontSize: 13, color: c.muted },
  pressed: { opacity: 0.7 },
});
