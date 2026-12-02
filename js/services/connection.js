import { state } from '../state.js';
import { showToast } from '../components/toast.js';

// Metadados dos listeners ativos.
const metadata = {
    lists: null,
    items: null
};

// Inicializa o monitoramento da conexão.
export function initConnection() {

    window.addEventListener('online', renderConnection);
    window.addEventListener('offline', renderConnection);

    renderConnection();
}

// Atualiza os metadados recebidos do Firestore.
export function updateConnectionMetadata(source, value) {

    metadata[source] = value;

    renderConnection();
}

// Limpa os dados de conexão da sessão anterior.
export function resetConnection() {

    metadata.lists = null;
    metadata.items = null;

    renderConnection();
}

// Verifica se uma operação pode ser iniciada online.
export function requireOnline() {

    if (navigator.onLine) return true;

    showToast(
        'Esta operação precisa de conexão com a internet.',
        'warning'
    );

    return false;
}

// Atualiza o indicador visual.
function renderConnection() {

    const banner = document.getElementById('connection-banner');
    const title = document.getElementById('connection-title');
    const message = document.getElementById('connection-message');

    if (!state.currentUser) {
        banner.classList.add('hidden');
        return;
    }

    banner.classList.remove(
        'connection-offline',
        'connection-syncing'
    );

    const snapshots = Object.values(metadata).filter(Boolean);

    const hasPendingWrites = snapshots.some(
        snapshot => snapshot.hasPendingWrites
    );

    const fromCache = snapshots.some(
        snapshot => snapshot.fromCache
    );

    if (!navigator.onLine) {

        banner.classList.add('connection-offline');

        title.textContent = 'Você está offline';

        message.textContent =
            'Utilize os dados disponíveis neste dispositivo.';

    } else if (hasPendingWrites || fromCache) {

        banner.classList.add('connection-syncing');

        title.textContent = 'Sincronizando dados...';

        message.textContent =
            'Aguardando confirmação do servidor.';

    } else {

        banner.classList.add('hidden');
        return;
    }

    banner.classList.remove('hidden');
}