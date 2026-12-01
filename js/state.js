// Estado compartilhado da aplicação.
export const state = {

    // Usuário autenticado e lista selecionada.
    currentUser: null,
    currentListId: null,

    // Filtro de tarefas selecionado.
    currentFilter: 'all',

    // Funções de encerramento dos listeners.
    unsubscribeLists: null,
    unsubscribeItems: null,

    // Dados carregados do Firestore.
    cachedLists: [],
    cachedItems: [],

    // Identifica a lista monitorada atualmente.
    listeningListId: null

};