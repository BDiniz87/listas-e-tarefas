
import { showToast } from './components/toast.js';

// Converte textos em HTML seguro.
export function escapeHtml(text) {
    const div = document.createElement('div');

    div.textContent = text;

    return div.innerHTML;
}

// Centraliza o tratamento de erros da aplicação.
export function handleError(error, message) {
    console.error(message, error);

    showToast(message, 'error', 6000);
}
