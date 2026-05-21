const API_BASE = 'http://127.0.0.1:3000/api';

document.addEventListener('DOMContentLoaded', () => {
    const username = localStorage.getItem('username');
    if (username) {
        document.getElementById('displayUsername').textContent = username;
    }

    document.getElementById('post-type').addEventListener('change', syncDetailFields);
    document.getElementById('post-form').addEventListener('submit', submitPost);
    syncDetailFields();
});

function syncDetailFields() {
    const isRoomPost = document.getElementById('post-type').value === 'room_for_rent';
    document.getElementById('room-fields').hidden = !isRoomPost;
    document.getElementById('need-fields').hidden = isRoomPost;
}

async function submitPost(event) {
    event.preventDefault();

    const userId = localStorage.getItem('userId');
    if (!userId) {
        setStatus('Bạn cần đăng nhập trước khi gửi bài.', 'error');
        return;
    }

    const postType = document.getElementById('post-type').value;
    const payload = {
        user_id: Number(userId),
        post_type: postType,
        title: document.getElementById('post-title').value.trim(),
        content: document.getElementById('post-content').value.trim(),
        image_urls: [document.getElementById('image-url').value.trim()].filter(Boolean)
    };

    if (postType === 'room_for_rent') {
        Object.assign(payload, {
            price: document.getElementById('room-price').value,
            area: document.getElementById('room-area').value,
            address: document.getElementById('room-address').value.trim(),
            district: document.getElementById('room-district').value.trim(),
            city: document.getElementById('room-city').value.trim(),
            is_available: document.getElementById('room-available').checked
        });
    } else {
        Object.assign(payload, {
            budget: document.getElementById('need-budget').value,
            preferred_location: document.getElementById('need-location').value.trim(),
            gender_preference: document.getElementById('need-gender').value
        });
    }

    const button = document.getElementById('btn-submit-post');
    button.disabled = true;
    setStatus('Đang gửi bài...', '');

    try {
        const res = await fetch(`${API_BASE}/posts`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();

        if (!res.ok) {
            throw new Error(data.error || 'Không thể gửi bài.');
        }

        event.target.reset();
        syncDetailFields();
        setStatus(`Bài #${data.id} đã gửi. Bài sẽ xuất hiện sau khi được duyệt.`, 'success');
    } catch (err) {
        setStatus(err.message, 'error');
    } finally {
        button.disabled = false;
    }
}

function setStatus(message, type) {
    const status = document.getElementById('form-status');
    status.textContent = message;
    status.className = `form-status ${type}`.trim();
}
