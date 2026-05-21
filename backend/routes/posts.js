const express = require('express');
const router = express.Router();
const pool = require('../db');

const POST_TYPES = new Set(['room_for_rent', 'find_roommate', 'find_room']);

function normalizePostType(value) {
    return value === 'rent_out' ? 'room_for_rent' : value;
}

function parseNumber(value) {
    if (value === '' || value === null || value === undefined) return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

// GET /api/posts
// Danh sach bai da duyet, co ho tro loc loai bai, khu vuc va muc gia.
router.get('/posts', async (req, res) => {
    const status = req.query.status === 'pending' ? 'pending' : 'approved';
    const postType = normalizePostType(req.query.post_type);
    const keyword = String(req.query.keyword || '').trim();
    const price = String(req.query.price || '').trim();

    const where = ['p.status = ?'];
    const params = [status];

    if (postType && POST_TYPES.has(postType)) {
        where.push('p.post_type = ?');
        params.push(postType);
    }

    if (keyword) {
        const likeKeyword = `%${keyword}%`;
        where.push(`(
            p.title LIKE ?
            OR p.content LIKE ?
            OR rd.address LIKE ?
            OR rd.district LIKE ?
            OR rd.city LIKE ?
            OR rm.preferred_location LIKE ?
        )`);
        params.push(likeKeyword, likeKeyword, likeKeyword, likeKeyword, likeKeyword, likeKeyword);
    }

    if (price === '<2m') {
        where.push('COALESCE(rd.price, rm.budget) < ?');
        params.push(2000000);
    } else if (price === '2m-4m') {
        where.push('COALESCE(rd.price, rm.budget) BETWEEN ? AND ?');
        params.push(2000000, 4000000);
    } else if (price === '>4m') {
        where.push('COALESCE(rd.price, rm.budget) > ?');
        params.push(4000000);
    }

    try {
        const [posts] = await pool.query(
            `SELECT p.id, p.title, p.content, p.post_type, p.created_at,
                    rd.price, rd.area, rd.address, rd.city, rd.district, rd.is_available,
                    rm.budget, rm.preferred_location, rm.gender_preference,
                    (SELECT image_url FROM Images WHERE post_id = p.id ORDER BY id ASC LIMIT 1) AS image_url
             FROM Posts p
             LEFT JOIN RoomDetails rd ON rd.post_id = p.id
             LEFT JOIN RoommateDetails rm ON rm.post_id = p.id
             WHERE ${where.join(' AND ')}
             ORDER BY p.created_at DESC
             LIMIT 60`,
            params
        );

        res.json(posts);
    } catch (err) {
        console.error('Loi GET /api/posts', err);
        res.status(500).json({ error: 'Loi server.' });
    }
});

// POST /api/posts
// MVP dang bai: bai moi o trang thai pending de phu hop schema kiem duyet.
router.post('/posts', async (req, res) => {
    const {
        user_id,
        title,
        content,
        post_type,
        price,
        area,
        address,
        city,
        district,
        is_available,
        budget,
        preferred_location,
        gender_preference,
        image_urls
    } = req.body;

    const userId = parseNumber(user_id);
    const normalizedType = normalizePostType(post_type);
    const cleanedTitle = String(title || '').trim();
    const cleanedContent = String(content || '').trim();

    if (!userId || !cleanedTitle || !cleanedContent || !POST_TYPES.has(normalizedType)) {
        return res.status(400).json({ error: 'Thieu thong tin bai dang bat buoc.' });
    }

    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        const [postResult] = await conn.query(
            `INSERT INTO Posts (user_id, title, content, post_type, status)
             VALUES (?, ?, ?, ?, 'pending')`,
            [userId, cleanedTitle, cleanedContent, normalizedType]
        );

        const postId = postResult.insertId;

        if (normalizedType === 'room_for_rent') {
            const roomPrice = parseNumber(price);
            const roomArea = parseNumber(area);

            if (!roomPrice || !address || !city || !district) {
                await conn.rollback();
                return res.status(400).json({ error: 'Bai cho thue can gia, dia chi, quan huyen va thanh pho.' });
            }

            await conn.query(
                `INSERT INTO RoomDetails (post_id, price, area, address, city, district, is_available)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [
                    postId,
                    roomPrice,
                    roomArea,
                    String(address).trim(),
                    String(city).trim(),
                    String(district).trim(),
                    is_available !== false
                ]
            );
        } else {
            const roommateBudget = parseNumber(budget);

            if (!roommateBudget || !preferred_location) {
                await conn.rollback();
                return res.status(400).json({ error: 'Bai tim phong hoac tim nguoi o ghep can ngan sach va khu vuc.' });
            }

            await conn.query(
                `INSERT INTO RoommateDetails
                    (post_id, budget, preferred_location, gender_preference, description)
                 VALUES (?, ?, ?, ?, ?)`,
                [
                    postId,
                    roommateBudget,
                    String(preferred_location).trim(),
                    ['male', 'female', 'any'].includes(gender_preference) ? gender_preference : 'any',
                    cleanedContent
                ]
            );
        }

        const urls = Array.isArray(image_urls)
            ? image_urls.map(url => String(url || '').trim()).filter(Boolean).slice(0, 5)
            : [];

        for (const url of urls) {
            await conn.query('INSERT INTO Images (post_id, image_url) VALUES (?, ?)', [postId, url]);
        }

        await conn.commit();
        res.status(201).json({
            id: postId,
            status: 'pending',
            message: 'Bai dang da duoc gui va dang cho duyet.'
        });
    } catch (err) {
        await conn.rollback();
        console.error('Loi POST /api/posts', err);
        res.status(500).json({ error: 'Loi server.' });
    } finally {
        conn.release();
    }
});

module.exports = router;
