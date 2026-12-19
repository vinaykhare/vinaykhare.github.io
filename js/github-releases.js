/**
 * Fetches latest GitHub Release assets (.exe, .apk, .zip, etc.) for repositories
 * under github.com/vinaykhare and hydrates download containers/buttons gracefully.
 *
 * Usage on dedicated project pages:
 *   <div data-github-releases="type_the_clipboard"></div>
 *   <span data-github-version="type_the_clipboard"></span>
 *
 * Usage on index cards or hero CTA buttons:
 *   <a data-github-download-btn="type_the_clipboard" href="https://github.com/vinaykhare/type_the_clipboard/releases">
 *     ...
 *   </a>
 */
(function () {
    const GITHUB_OWNER = 'vinaykhare';
    const CACHE_TTL_MS = 10 * 60 * 1000;

    function formatBytes(bytes) {
        if (!bytes || bytes <= 0) return '';
        const mb = bytes / (1024 * 1024);
        if (mb >= 1) return `${mb.toFixed(1)} MB`;
        const kb = bytes / 1024;
        return `${Math.round(kb)} KB`;
    }

    function formatDate(isoStr) {
        if (!isoStr) return '';
        try {
            return new Date(isoStr).toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'short',
                day: 'numeric'
            });
        } catch {
            return '';
        }
    }

    function classifyAsset(name) {
        const lower = (name || '').toLowerCase();
        if (lower.endsWith('.apk')) {
            return { label: 'Android APK', platform: 'Android', icon: 'fab fa-android', bg: 'bg-success-subtle text-success' };
        }
        if (lower.endsWith('.aab')) {
            return { label: 'Android Bundle', platform: 'Android', icon: 'fab fa-android', bg: 'bg-success-subtle text-success' };
        }
        if (lower.endsWith('.exe') || lower.endsWith('.msi')) {
            return { label: 'Windows Installer', platform: 'Windows', icon: 'fab fa-windows', bg: 'bg-primary-subtle text-primary' };
        }
        if (lower.endsWith('.zip') && lower.includes('win')) {
            return { label: 'Windows Portable (ZIP)', platform: 'Windows', icon: 'fab fa-windows', bg: 'bg-primary-subtle text-primary' };
        }
        if (lower.endsWith('.dmg')) {
            return { label: 'macOS DMG', platform: 'macOS', icon: 'fab fa-apple', bg: 'bg-secondary-subtle text-dark' };
        }
        if (lower.endsWith('.appimage') || lower.endsWith('.deb') || lower.endsWith('.tar.gz')) {
            return { label: 'Linux Package', platform: 'Linux', icon: 'fab fa-linux', bg: 'bg-warning-subtle text-dark' };
        }
        return { label: 'Release Asset', platform: 'Binary', icon: 'fas fa-box-archive', bg: 'bg-secondary-subtle text-secondary' };
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    async function fetchLatestRelease(repo) {
        const cacheKey = `gh_release_${GITHUB_OWNER}_${repo}`;
        try {
            const cached = sessionStorage.getItem(cacheKey);
            if (cached) {
                const parsed = JSON.parse(cached);
                if (Date.now() - parsed.ts < CACHE_TTL_MS) {
                    return parsed.data;
                }
            }
        } catch {
            // sessionStorage may be unavailable in restricted contexts
        }

        const apiUrl = `https://api.github.com/repos/${GITHUB_OWNER}/${repo}/releases/latest`;
        const resp = await fetch(apiUrl, { headers: { Accept: 'application/vnd.github+json' } });

        if (resp.status === 404) {
            const result = { notFound: true };
            try { sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data: result })); } catch {}
            return result;
        }
        if (!resp.ok) {
            throw new Error(`GitHub API returned ${resp.status}`);
        }

        const data = await resp.json();
        try { sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data })); } catch {}
        return data;
    }

    function renderFallback(container, repo, message) {
        const releasesUrl = `https://github.com/${GITHUB_OWNER}/${repo}/releases`;
        container.innerHTML = `
            <div class="d-flex align-items-center justify-content-between flex-wrap gap-3">
                <div>
                    <div class="fw-semibold text-dark mb-1">
                        <i class="fas fa-clock text-secondary me-2"></i>${escapeHtml(message)}
                    </div>
                    <p class="small text-muted mb-0">
                        You can clone or build from source on GitHub, or check the releases page for future builds.
                    </p>
                </div>
                <a href="${releasesUrl}" target="_blank" rel="noopener" class="btn btn-outline-primary btn-pill btn-sm">
                    <i class="fab fa-github me-1"></i> View Releases
                </a>
            </div>
        `;
    }

    function renderRelease(container, repo, release) {
        const releasesUrl = `https://github.com/${GITHUB_OWNER}/${repo}/releases`;
        const assets = Array.isArray(release.assets) ? release.assets : [];
        const tag = release.tag_name || 'Latest';
        const published = formatDate(release.published_at);

        if (assets.length === 0) {
            renderFallback(container, repo, `Release ${tag} published without binary attachments.`);
            return;
        }

        const rowsHtml = assets.map(asset => {
            const info = classifyAsset(asset.name);
            const size = formatBytes(asset.size);
            const downloads = typeof asset.download_count === 'number'
                ? `${asset.download_count.toLocaleString()} download${asset.download_count === 1 ? '' : 's'}`
                : '';
            const metaParts = [info.label, size, downloads].filter(Boolean).join(' · ');

            return `
                <div class="asset-row">
                    <div class="d-flex align-items-center gap-3">
                        <div class="asset-icon ${info.bg}">
                            <i class="${info.icon}"></i>
                        </div>
                        <div>
                            <div class="fw-semibold text-dark">${escapeHtml(asset.name)}</div>
                            <div class="small text-muted">${escapeHtml(metaParts)}</div>
                        </div>
                    </div>
                    <a href="${escapeHtml(asset.browser_download_url)}" class="btn btn-primary btn-sm rounded-pill px-3" rel="noopener">
                        <i class="fas fa-download me-1"></i> Download
                    </a>
                </div>
            `;
        }).join('');

        container.innerHTML = `
            <div class="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
                <div>
                    <span class="badge bg-success-subtle text-success border border-success-subtle rounded-pill px-3 py-1 me-2">
                        <i class="fas fa-tag me-1"></i> ${escapeHtml(tag)}
                    </span>
                    ${published ? `<span class="small text-muted">Released ${escapeHtml(published)}</span>` : ''}
                </div>
                <a href="${escapeHtml(release.html_url || releasesUrl)}" target="_blank" rel="noopener" class="small text-decoration-none fw-semibold">
                    Release notes <i class="fas fa-arrow-up-right-from-square ms-1"></i>
                </a>
            </div>
            ${rowsHtml}
        `;
    }

    function hydrateHeroButton(btn, release) {
        if (!release || release.notFound || !Array.isArray(release.assets) || release.assets.length === 0) {
            return;
        }
        const preferred = release.assets.find(a => /\.(exe|msi|apk)$/i.test(a.name)) || release.assets[0];
        if (!preferred) return;

        const info = classifyAsset(preferred.name);
        btn.href = preferred.browser_download_url;
        btn.removeAttribute('target');
        const tag = release.tag_name ? ` (${release.tag_name})` : '';
        const iconClass = info.platform === 'Android' ? 'fab fa-android'
            : info.platform === 'Windows' ? 'fab fa-windows'
            : 'fas fa-download';
        btn.innerHTML = `<i class="${iconClass} me-2"></i>Download ${escapeHtml(info.platform)}${escapeHtml(tag)}`;
    }

    async function init() {
        const repoSet = new Set();
        document.querySelectorAll('[data-github-releases]').forEach(el => repoSet.add(el.dataset.githubReleases));
        document.querySelectorAll('[data-github-version]').forEach(el => repoSet.add(el.dataset.githubVersion));
        document.querySelectorAll('[data-github-download-btn]').forEach(el => repoSet.add(el.dataset.githubDownloadBtn));

        await Promise.all(Array.from(repoSet).map(async repo => {
            if (!repo) return;
            const releaseContainers = document.querySelectorAll(`[data-github-releases="${repo}"]`);
            const versionEls = document.querySelectorAll(`[data-github-version="${repo}"]`);
            const downloadBtns = document.querySelectorAll(`[data-github-download-btn="${repo}"]`);

            try {
                const release = await fetchLatestRelease(repo);
                if (release.notFound) {
                    releaseContainers.forEach(el => renderFallback(el, repo, 'Pre-built binaries coming soon'));
                    versionEls.forEach(el => { el.textContent = 'Source Available'; });
                    return;
                }
                releaseContainers.forEach(el => renderRelease(el, repo, release));
                versionEls.forEach(el => {
                    el.textContent = release.tag_name ? `Latest: ${release.tag_name}` : 'Latest Release';
                });
                downloadBtns.forEach(btn => hydrateHeroButton(btn, release));
            } catch {
                releaseContainers.forEach(el => renderFallback(el, repo, 'Unable to load releases automatically'));
            }
        }));
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
