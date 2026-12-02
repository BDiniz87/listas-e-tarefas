import { db } from './firebase.js';
import { state } from '../state.js';

import {
    collection,
    query,
    where,
    getDocsFromServer
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// Controla o pré-carregamento durante a sessão.
let currentUserId = null;

const preparedLists = new Set();
const loadingLists = new Set();

// Prepara as tarefas das listas para utilização offline.
export async function preloadListsForOffline(lists) {

    const userId = state.currentUser?.uid;

    if (!userId) return;

    // Reinicia o controle quando o usuário muda.
    if (currentUserId !== userId) {
        currentUserId = userId;
        preparedLists.clear();
        loadingLists.clear();
    }

    // Evita consultas ao servidor quando estiver offline.
    if (!navigator.onLine) return;

    for (const list of lists) {

        // Interrompe se o usuário mudou durante o processo.
        if (state.currentUser?.uid !== userId) return;

        // Ignora listas que já não estão disponíveis.
        if (!state.cachedLists.some(item => item.id === list.id)) {
            continue;
        }

        // A lista selecionada já possui um listener ativo.
        if (list.id === state.listeningListId &&
            state.unsubscribeItems) {
            continue;
        }

        const key = `${userId}:${list.id}`;

        // Evita consultas repetidas ou simultâneas.
        if (preparedLists.has(key) || loadingLists.has(key)) {
            continue;
        }

        loadingLists.add(key);

        try {

            const q = query(
                collection(db, "items"),
                where("listId", "==", list.id)
            );

            const snapshot = await getDocsFromServer(q);

            if (state.currentUser?.uid !== userId) return;

            preparedLists.add(key);

            console.info(
                `Lista preparada para uso offline: ${list.title}`,
                `${snapshot.size} tarefas`
            );

        } catch (error) {

            console.warn(
                `Não foi possível preparar a lista ${list.title}.`,
                error
            );

        } finally {

            loadingLists.delete(key);

        }
    }
}