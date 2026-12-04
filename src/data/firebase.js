import { initializeApp } from "firebase/app";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore";
import { getAuth, GoogleAuthProvider } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyAQAi7Nlpp-m-c-hW6h54_2-OutOAikVmI",
  authDomain: "financas-marcio-joelia.firebaseapp.com",
  projectId: "financas-marcio-joelia",
  storageBucket: "financas-marcio-joelia.firebasestorage.app",
  messagingSenderId: "300500709607",
  appId: "1:300500709607:web:430473e374deedce3b7242"
};

const app = initializeApp(firebaseConfig);
// Cache offline nativo do Firestore (IndexedDB), compartilhado entre abas do mesmo aparelho.
// Para apagar do aparelho: "Sair e apagar os dados deste aparelho" (data/sairDoAparelho.js).
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  ignoreUndefinedProperties: true,
});
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
