// Modos de ordenação disponíveis.
export const SORT_MODES = [
    'pending',
    'recent',
    'old',
    'az',
    'za'
];

// Ordenação padrão.
export const DEFAULT_SORT = 'pending';

// Verifica se o modo de ordenação é válido.
export function isValidSort(mode) {
    return SORT_MODES.includes(mode);
}

// Obtém a preferência salva no navegador.
export function loadSortPreference(userId) {
    if (!userId) return DEFAULT_SORT;

    try {
        const saved = localStorage.getItem(
            `listas-tarefas:sort:${userId}`
        );

        return isValidSort(saved)
            ? saved
            : DEFAULT_SORT;

    } catch (error) {
        console.warn(
            'Não foi possível carregar a ordenação.',
            error
        );

        return DEFAULT_SORT;
    }
}

// Salva a preferência individual do usuário.
export function saveSortPreference(userId, mode) {
    if (!userId || !isValidSort(mode)) return;

    try {
        localStorage.setItem(
            `listas-tarefas:sort:${userId}`,
            mode
        );

    } catch (error) {
        console.warn(
            'Não foi possível salvar a ordenação.',
            error
        );
    }
}

// Ordenação alfabética em português.
const collator = new Intl.Collator('pt-BR', {
    sensitivity: 'base',
    numeric: true
});

// Ordena as tarefas sem modificar o array original.
export function sortItems(items, mode = DEFAULT_SORT) {

    // Referência única para datas ainda não confirmadas.
    const now = Date.now();

    const getTime = item =>
        item.createdAt?.toMillis() ?? now;

    const newestFirst = (a, b) =>
        getTime(b) - getTime(a);

    const alphabetical = (a, b) =>
        collator.compare(a.text, b.text);

    return [...items].sort((a, b) => {

        switch (mode) {

            case 'recent':
                return newestFirst(a, b);

            case 'old':
                return getTime(a) - getTime(b);

            case 'az':
                return alphabetical(a, b)
                    || newestFirst(a, b);

            case 'za':
                return alphabetical(b, a)
                    || newestFirst(a, b);

            case 'pending':
            default:
                return Number(Boolean(a.completed))
                    - Number(Boolean(b.completed))
                    || newestFirst(a, b);
        }
    });
}