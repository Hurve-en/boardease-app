import AsyncStorage from "@react-native-async-storage/async-storage";
import * as aesjs from "aes-js";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";

// A session is too large for SecureStore, so only its AES key lives there and
// the encrypted session stays in AsyncStorage as "v1:<counter>:<data>".
const PREFIX = "v1:";
const { toBytes, fromBytes } = aesjs.utils.hex;

function cipher(key: Uint8Array, counter: Uint8Array) {
  return new aesjs.ModeOfOperation.ctr(key, new aesjs.Counter(counter));
}

async function setItem(name: string, value: string) {
  let stored = await SecureStore.getItemAsync(name);
  if (!stored) {
    stored = fromBytes(Crypto.getRandomBytes(32));
    await SecureStore.setItemAsync(name, stored);
  }
  const counter = Crypto.getRandomBytes(16);
  // A copy, because the counter is advanced in place while encrypting.
  const encrypted = cipher(toBytes(stored), new Uint8Array(counter))
    .encrypt(aesjs.utils.utf8.toBytes(value));
  await AsyncStorage.setItem(name, `${PREFIX}${fromBytes(counter)}:${fromBytes(encrypted)}`);
}

async function getItem(name: string) {
  const value = await AsyncStorage.getItem(name);
  if (value === null) return null;
  // Saved by an older version of the app: keep the user signed in.
  if (!value.startsWith(PREFIX)) {
    await setItem(name, value);
    return value;
  }
  const stored = await SecureStore.getItemAsync(name);
  if (!stored) return null;
  const [counter, data] = value.slice(PREFIX.length).split(":");
  return aesjs.utils.utf8.fromBytes(
    cipher(toBytes(stored), toBytes(counter)).decrypt(toBytes(data)),
  );
}

async function removeItem(name: string) {
  await AsyncStorage.removeItem(name);
  await SecureStore.deleteItemAsync(name);
}

export const secureStorage = { getItem, setItem, removeItem };
