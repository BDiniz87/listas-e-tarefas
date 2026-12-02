import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import {
    initializeFirestore,
    persistentLocalCache,
    persistentMultipleTabManager
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyB-fSxKkRWfB2ysKWZ9002HqZPHhaaXqU8",
  authDomain: "listas-e-tarefas-web.firebaseapp.com",
  projectId: "listas-e-tarefas-web",
  storageBucket: "listas-e-tarefas-web.firebasestorage.app",
  messagingSenderId: "439757256186",
  appId: "1:439757256186:web:f3bf0f077b235d8db82043"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
// Inicializa o Firestore com persistência local.
// Permite consultar dados armazenados e sincronizar
// alterações pendentes quando a conexão retornar.
export const db = initializeFirestore(app, {
    localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager()
    })
});