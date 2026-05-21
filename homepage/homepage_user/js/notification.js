const NOTIFICATION_API_BASE = 'http://127.0.0.1:3000/api';

// Mở/đóng panel thông báo 
function toggleNotification(event) {
    event.stopPropagation();

    const messfPanel = document.getElementById("messagePanel");
    if (messfPanel && messfPanel.classList.contains("show")) {
        messfPanel.classList.remove("show");
    } 

    const panel = document.getElementById("notificationPanel");
    panel.classList.toggle("show");

    if (panel.classList.contains("show")) {
        loadNotifications(); // gọi API khi mở
    }
}

// Gọi API lấy danh sách thông báo
async function loadNotifications() {
    const userId = localStorage.getItem("userId");
    const list = document.getElementById("notif-list");

    try {
        const res = await fetch(`${NOTIFICATION_API_BASE}/notifications?user_id=${userId}`);
        const data = await res.json();

        if (data.length === 0) {
            list.innerHTML = `<div class="notif-empty">Không có thông báo nào</div>`;
            return;
        }

        list.innerHTML = data.map(n => `
            <div class="notif-item ${n.is_read ? '' : 'unread'}" 
                 onclick="handleNotifClick(${n.id}, ${n.post_id})">
                <img class="notif-avatar" 
                     src="${n.sender_avatar || 'https://via.placeholder.com/38'}" />
                <div>
                    <div class="notif-text">${n.message}</div>
                    <div class="notif-time">${timeAgo(n.created_at)}</div>
                </div>
            </div>
        `).join('');

        // Cập nhật badge chính xác từ API
        await loadUnreadCount();

    } catch (err) {
        list.innerHTML = `<div class="notif-empty">Lỗi tải thông báo</div>`;
    }
}

// Click vào thông báo → đánh dấu đọc + chuyển trang
async function handleNotifClick(notifId, postId) {
    await fetch(`${NOTIFICATION_API_BASE}/notifications/${notifId}/read`, { method: 'PATCH' });
    if (postId) window.location.href = `posts_detail.html?id=${postId}`;
}

// Đánh dấu tất cả đã đọc
async function markAllRead() {
    const userId = localStorage.getItem("userId");
    await fetch(`${NOTIFICATION_API_BASE}/notifications/read-all?user_id=${userId}`, { method: 'PATCH' });
    loadNotifications();
}

// Gọi API đếm số thông báo chưa đọc (chính xác, không bị giới hạn bởi LIMIT 20)
async function loadUnreadCount() {
    const userId = localStorage.getItem("userId");
    if (!userId) return;

    try {
        const res = await fetch(`${NOTIFICATION_API_BASE}/notifications/unread-count?user_id=${userId}`);
        const data = await res.json();
        const badge = document.getElementById("notif-badge");
        badge.textContent = data.count || '0';
    } catch (err) {
        console.error("Lỗi đếm thông báo chưa đọc:", err);
    }
}

// Tự động load badge khi mở trang
document.addEventListener("DOMContentLoaded", () => {
    loadUnreadCount();
});
