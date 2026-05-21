// ===== SEARCH.JS - Logic tìm kiếm bài đăng =====

// Hàm tìm kiếm bài đăng
function searchPosts() {
    const postType = document.getElementById("postTypeFilter").value;
    const keyword = document.getElementById("searchInput").value.trim();
    const price = document.getElementById("priceFilter").value;

    const params = new URLSearchParams();
    if (postType) params.set("post_type", postType);
    if (keyword) params.set("keyword", keyword);
    if (price) params.set("price", price);

    const query = params.toString();
    window.history.replaceState({}, "", query ? `?${query}` : window.location.pathname);
    loadPosts({ postType, keyword, price });
}

function resetSearchFilters() {
    document.getElementById("postTypeFilter").value = "";
    document.getElementById("searchInput").value = "";
    document.getElementById("priceFilter").value = "";
    window.history.replaceState({}, "", window.location.pathname);
    loadPosts({});
}

document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("searchInput")?.addEventListener("keydown", event => {
        if (event.key === "Enter") searchPosts();
    });
});
