// App secundário do projeto jm-doceria (Fábrica JM). Somente leitura a partir deste app.
// authFabrica tem sessão própria (e-mail e senha da conta do app JM Doceria), independente do Google do app principal.
import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyD8M_cGC39Eofd-NuA6Q6AeRtA1cq0r28I",
  authDomain: "jm-doceria.firebaseapp.com",
  projectId: "jm-doceria",
  storageBucket: "jm-doceria.firebasestorage.app",
  messagingSenderId: "527746181341",
  appId: "1:527746181341:web:d0cd80afbb55a7d18e5334"
};

const fabricaApp = getApps().some((a) => a.name === "fabricaJM")
  ? getApp("fabricaJM")
  : initializeApp(firebaseConfig, "fabricaJM");

export const dbFabrica = getFirestore(fabricaApp);
export const authFabrica = getAuth(fabricaApp);
