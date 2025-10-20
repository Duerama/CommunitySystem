import { initializeApp, getApps } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getFunctions } from "firebase/functions";

const firebaseConfig = {
  apiKey: "AIzaSyDIwULRYxGwKQvu7QVErWGxGb-HgUWWBwI",
  authDomain: "community-system-a146d.firebaseapp.com",
  projectId: "community-system-a146d",
  storageBucket: "community-system-a146d.appspot.com", // ✅ แก้กลับเป็น .appspot.com
  messagingSenderId: "588191744482",
  appId: "1:588191744482:web:62f89b63ca546f7ec139bb",
  measurementId: "G-0C2PD22GM0",
};

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const functions = getFunctions(app, "us-central1");

if (import.meta.env.DEV) {
  console.log("[firebase] inited", auth.app.options.projectId);
}
