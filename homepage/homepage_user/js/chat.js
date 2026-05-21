// Trang chat day du dung cung API voi popup message.js.
const API_BASE = 'http://127.0.0.1:3000/api';
const POLL_INTERVAL = 5000;

let currentUserId = null;
let currentContactId = null;
let conversations = [];
let pollTimer = null;

document.addEventListener('DOMContentLoaded', async () => {
    currentUserId = localStorage.getItem('userId');
    const username = localStorage.getItem('username');

    document.getElementById('displayUsername').textContent = username || 'Tài khoản';
    document.getElementById('chatInput').addEventListener('keydown', event => {
        if (event.key === 'Enter') {
            event.preventDefault();
            sendMessage();
        }
    });

    await loadConversations();
    await loadUnreadBadge();
    openConversationFromUrl();
});

async function loadConversations() {
    const list = document.getElementById('conversationList');
    if (!currentUserId) {
        list.innerHTML = renderConversationState('Đăng nhập để xem tin nhắn.');
        return;
    }

    try {
        const res = await fetch(`${API_BASE}/conversations?user_id=${currentUserId}`);
        if (!res.ok) throw new Error('Không thể tải hội thoại.');

        conversations = await res.json();
        if (conversations.length === 0) {
            list.innerHTML = renderConversationState('Chưa có cuộc trò chuyện nào.');
            return;
        }

        list.innerHTML = conversations.map(conv => {
            const active = Number(conv.contact_id) === Number(currentContactId);
            const unread = Number(conv.unread_count) > 0;
            return `
                <div class="conversation-item ${unread ? 'unread' : ''} ${active ? 'active' : ''}"
                    id="conv-${conv.conversation_id}"
                    onclick="openConversation(${conv.contact_id})">
                    <img class="conv-avatar" src="${escapeHtml(conv.contact_avatar || 'https://via.placeholder.com/50')}"
                        onerror="this.src='https://via.placeholder.com/50'" alt="">
                    <div class="conv-info">
                        <div class="conv-info-top">
                            <span class="conv-name">${escapeHtml(conv.contact_name || 'Người dùng')}</span>
                            <span class="conv-time">${timeAgo(conv.last_message_time)}</span>
                        </div>
                        <div class="conv-last-msg">${escapeHtml(conv.last_message || 'Chưa có tin nhắn')}</div>
                    </div>
                    ${unread ? `<span class="conv-unread-badge">${conv.unread_count}</span>` : ''}
                </div>
            `;
        }).join('');
    } catch (err) {
        console.error('Lỗi load conversations:', err);
        list.innerHTML = renderConversationState('Không thể tải cuộc trò chuyện.');
    }
}

function renderConversationState(message) {
    return `
        <div class="no-conversations">
            <div class="empty-chat-icon">💬</div>
            <p>${escapeHtml(message)}</p>
        </div>
    `;
}

async function loadUnreadBadge() {
    const badge = document.getElementById('msg-badge');
    if (!currentUserId) {
        badge.style.display = 'none';
        return;
    }

    try {
        const res = await fetch(`${API_BASE}/messages/unread-count?user_id=${currentUserId}`);
        if (!res.ok) throw new Error('Không thể tải badge.');
        const data = await res.json();
        const count = Number(data.count) || 0;
        badge.textContent = count;
        badge.style.display = count > 0 ? 'flex' : 'none';
    } catch (err) {
        console.error('Lỗi load unread badge:', err);
    }
}

function openConversationFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const contactId = params.get('contact_id');
    const conversationId = params.get('conversation_id');

    if (contactId) {
        openConversation(Number(contactId), params.get('name'));
        return;
    }

    if (conversationId) {
        const conversation = conversations.find(conv => Number(conv.conversation_id) === Number(conversationId));
        if (conversation) openConversation(conversation.contact_id);
    }
}

async function openConversation(contactId, contactName = '') {
    if (!currentUserId) return;

    currentContactId = Number(contactId);
    const conversation = conversations.find(conv => Number(conv.contact_id) === currentContactId);

    document.querySelectorAll('.conversation-item').forEach(item => item.classList.remove('active'));
    if (conversation) {
        document.getElementById(`conv-${conversation.conversation_id}`)?.classList.add('active');
    }

    document.getElementById('chatEmptyState').style.display = 'none';
    document.getElementById('chatSidebar').classList.add('hidden');
    document.getElementById('chatPanel').classList.add('active');
    document.getElementById('chatHeader').style.display = 'flex';
    document.getElementById('messagesArea').style.display = 'block';
    document.getElementById('chatInputBar').style.display = 'flex';
    document.getElementById('chatContactName').textContent =
        conversation?.contact_name || contactName || 'Người dùng';
    document.getElementById('chatAvatar').src =
        conversation?.contact_avatar || 'https://via.placeholder.com/40';
    document.getElementById('chatPostLink').textContent = '';

    await loadMessages();
    await markAsRead();
    startPolling();
    document.getElementById('chatInput').focus();
}

async function loadMessages() {
    if (!currentContactId) return;

    const list = document.getElementById('messagesList');
    try {
        const res = await fetch(
            `${API_BASE}/messages?user_id=${currentUserId}&contact_id=${currentContactId}`
        );
        if (!res.ok) throw new Error('Không thể tải tin nhắn.');

        const messages = await res.json();
        if (messages.length === 0) {
            list.innerHTML = '<div class="message-placeholder">Chưa có tin nhắn. Hãy gửi lời chào.</div>';
            return;
        }

        let lastDate = '';
        list.innerHTML = messages.map(message => {
            const date = formatDate(message.created_at);
            const separator = date !== lastDate
                ? `<div class="date-separator"><span>${date}</span></div>`
                : '';
            lastDate = date;
            const sent = Number(message.sender_id) === Number(currentUserId);

            return `${separator}
                <div class="message-row ${sent ? 'sent' : 'received'}">
                    <div class="message-bubble">
                        <div>${escapeHtml(message.content)}</div>
                        <span class="msg-time">${formatTime(message.created_at)}</span>
                    </div>
                </div>
            `;
        }).join('');
        scrollToBottom();
    } catch (err) {
        console.error('Lỗi load messages:', err);
        list.innerHTML = '<div class="message-placeholder error">Không thể tải tin nhắn.</div>';
    }
}

async function sendMessage() {
    if (!currentUserId || !currentContactId) return;

    const input = document.getElementById('chatInput');
    const content = input.value.trim();
    if (!content) return;

    const button = document.getElementById('btnSend');
    button.disabled = true;

    try {
        const res = await fetch(`${API_BASE}/messages`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                user_id: Number(currentUserId),
                contact_id: currentContactId,
                content
            })
        });
        if (!res.ok) {
            const data = await res.json();
            throw new Error(data.error || 'Gửi tin nhắn thất bại.');
        }

        input.value = '';
        await loadMessages();
        await loadConversations();
    } catch (err) {
        console.error('Lỗi send message:', err);
        alert(err.message);
    } finally {
        button.disabled = false;
    }
}

async function markAsRead() {
    if (!currentContactId) return;

    try {
        await fetch(
            `${API_BASE}/messages/read-all?user_id=${currentUserId}&contact_id=${currentContactId}`,
            { method: 'PATCH' }
        );
        await loadUnreadBadge();
    } catch (err) {
        console.error('Lỗi đánh dấu đã đọc:', err);
    }
}

function startPolling() {
    stopPolling();
    pollTimer = setInterval(async () => {
        await loadMessages();
        await loadConversations();
        await loadUnreadBadge();
    }, POLL_INTERVAL);
}

function stopPolling() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
}

function backToSidebar() {
    document.getElementById('chatSidebar').classList.remove('hidden');
    document.getElementById('chatPanel').classList.remove('active');
}

function toggleUserMenu(event) {
    event.stopPropagation();
    document.getElementById('userDropdown').classList.toggle('show');
}

function logout() {
    localStorage.removeItem('userId');
    localStorage.removeItem('username');
    window.location.href = '../../login_register/login/login.html';
}

window.onclick = event => {
    if (!event.target.closest('.user-profile')) {
        document.getElementById('userDropdown')?.classList.remove('show');
    }
};

function escapeHtml(value) {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function scrollToBottom() {
    const area = document.getElementById('messagesArea');
    if (area) area.scrollTop = area.scrollHeight;
}

function timeAgo(dateStr) {
    if (!dateStr) return '';
    const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (diff < 60) return 'vừa xong';
    if (diff < 3600) return `${Math.floor(diff / 60)} phút`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} giờ`;
    return formatDateShort(dateStr);
}

function formatTime(dateStr) {
    if (!dateStr) return '';
    return new Date(dateStr).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

function formatDate(dateStr) {
    const date = new Date(dateStr);
    const today = new Date();
    if (date.toDateString() === today.toDateString()) return 'Hôm nay';
    return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function formatDateShort(dateStr) {
    return new Date(dateStr).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}
