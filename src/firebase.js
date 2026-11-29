import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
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
export const db = getFirestore(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
