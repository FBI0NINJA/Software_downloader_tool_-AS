"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_ALLOWED_DOMAINS = void 0;
exports.seed = seed;
const db_1 = require("./db");
exports.DEFAULT_ALLOWED_DOMAINS = [
    'microsoft.com', 'office.com', 'microsoft365.com', 'google.com', 'mozilla.org', 'mozilla.net', 'visualstudio.com',
    'code.visualstudio.com', '7-zip.org', 'videolan.org', 'gimp.org', 'libreoffice.org', 'notepad-plus-plus.org',
    'python.org', 'git-scm.com', 'nodejs.org', 'audacityteam.org', 'obsproject.com', 'blender.org', 'krita.org',
    'inkscape.org', 'handbrake.fr', 'brave.com', 'malwarebytes.com', 'rarlab.com', 'voidtools.com', 'github.com',
    'ankiweb.net', 'obsidian.md', 'steampowered.com', 'cpuid.com', 'intel.com', 'nvidia.com', 'amd.com', 'adobe.com',
    'sourceforge.net', 'winscp.net', 'putty.org', 'wireshark.org', 'dropbox.com', 'zoom.us', 'apache.org', 'jetbrains.com'
];
const CATEGORIES = [
    ['microsoft-office', 'Microsoft Office', 'مايكروسوفت أوفيس', 'FileText'],
    ['programming', 'Programming & Development', 'البرمجة والتطوير', 'Code2'],
    ['graphic-design', 'Graphic Design', 'التصميم الجرافيكي', 'Palette'],
    ['video-editing', 'Video Editing', 'تحرير الفيديو', 'Film'],
    ['internet-browsers', 'Internet & Browsers', 'الإنترنت والمتصفحات', 'Globe'],
    ['security', 'Security & Antivirus', 'الأمان ومكافحة الفيروسات', 'ShieldCheck'],
    ['system-utilities', 'System Utilities', 'أدوات النظام', 'Wrench'],
    ['windows-tools', 'Windows Tools', 'أدوات ويندوز', 'AppWindow'],
    ['drivers', 'Drivers', 'التعريفات', 'Cpu'],
    ['audio-music', 'Audio & Music', 'الصوت والموسيقى', 'Music'],
    ['education', 'Education & Learning', 'التعليم والتعلم', 'GraduationCap'],
    ['productivity', 'Productivity', 'الإنتاجية', 'CheckSquare'],
    ['file-management', 'File Management', 'إدارة الملفات', 'FolderOpen'],
    ['compression', 'Compression Tools', 'أدوات الضغط', 'Archive'],
    ['gaming', 'Gaming Utilities', 'أدوات الألعاب', 'Gamepad2']
];
const SOFTWARE = [
    ['microsoft-word', 'Microsoft Word', 'microsoft-office', 'Microsoft', 'Word processor for documents, reports and letters.', 'https://www.microsoft.com/microsoft-365/word', 'https://www.microsoft.com/microsoft-365/word', 'Subscription / license required', 1, 1],
    ['microsoft-excel', 'Microsoft Excel', 'microsoft-office', 'Microsoft', 'Spreadsheets, formulas, charts and data analysis.', 'https://www.microsoft.com/microsoft-365/excel', 'https://www.microsoft.com/microsoft-365/excel', 'Subscription / license required', 1, 1],
    ['microsoft-powerpoint', 'Microsoft PowerPoint', 'microsoft-office', 'Microsoft', 'Presentation software for slides and talks.', 'https://www.microsoft.com/microsoft-365/powerpoint', 'https://www.microsoft.com/microsoft-365/powerpoint', 'Subscription / license required', 0, 1],
    ['microsoft-access', 'Microsoft Access', 'microsoft-office', 'Microsoft', 'Desktop database management tool.', 'https://www.microsoft.com/microsoft-365/access', 'https://www.microsoft.com/microsoft-365/access', 'Subscription / license required', 0, 1],
    ['microsoft-outlook', 'Microsoft Outlook', 'microsoft-office', 'Microsoft', 'Email, calendar and contacts.', 'https://www.microsoft.com/microsoft-365/outlook/email-and-calendar-software-microsoft-outlook', 'https://www.microsoft.com/microsoft-365/outlook/email-and-calendar-software-microsoft-outlook', 'Subscription / license required', 0, 1],
    ['microsoft-onenote', 'Microsoft OneNote', 'microsoft-office', 'Microsoft', 'Digital notebook for notes, sketches and clippings.', 'https://www.microsoft.com/microsoft-365/onenote/digital-note-taking-app', 'https://www.microsoft.com/microsoft-365/onenote/digital-note-taking-app', 'Free with Microsoft account', 0, 1],
    ['microsoft-365', 'Microsoft 365', 'microsoft-office', 'Microsoft', 'The complete Office suite with cloud services.', 'https://www.microsoft.com/microsoft-365', 'https://www.microsoft.com/microsoft-365/download-office', 'Subscription', 1, 1],
    ['google-chrome', 'Google Chrome', 'internet-browsers', 'Google', 'Fast, secure web browser from Google.', 'https://www.google.com/chrome/', 'https://www.google.com/chrome/', 'Free', 1, 0],
    ['mozilla-firefox', 'Mozilla Firefox', 'internet-browsers', 'Mozilla', 'Open-source, privacy-focused web browser.', 'https://www.mozilla.org/firefox/', 'https://www.mozilla.org/firefox/new/', 'Free / Open source', 1, 0],
    ['brave-browser', 'Brave Browser', 'internet-browsers', 'Brave Software', 'Privacy-first browser with built-in ad blocking.', 'https://brave.com/', 'https://brave.com/download/', 'Free / Open source', 0, 0],
    ['visual-studio-code', 'Visual Studio Code', 'programming', 'Microsoft', 'Lightweight, extensible source-code editor.', 'https://code.visualstudio.com/', 'https://code.visualstudio.com/download', 'Free', 1, 0],
    ['python', 'Python', 'programming', 'Python Software Foundation', 'Python programming language and interpreter.', 'https://www.python.org/', 'https://www.python.org/downloads/windows/', 'Free / Open source', 0, 0],
    ['git-for-windows', 'Git for Windows', 'programming', 'Git community', 'Distributed version control system.', 'https://git-scm.com/', 'https://git-scm.com/download/win', 'Free / Open source', 0, 0],
    ['nodejs', 'Node.js', 'programming', 'OpenJS Foundation', 'JavaScript runtime built on V8.', 'https://nodejs.org/', 'https://nodejs.org/en/download', 'Free / Open source', 0, 0],
    ['notepad-plus-plus', 'Notepad++', 'programming', 'Don Ho', 'Fast source-code and text editor.', 'https://notepad-plus-plus.org/', 'https://notepad-plus-plus.org/downloads/', 'Free / Open source', 0, 0],
    ['gimp', 'GIMP', 'graphic-design', 'GIMP Team', 'Advanced open-source image editor.', 'https://www.gimp.org/', 'https://www.gimp.org/downloads/', 'Free / Open source', 1, 0],
    ['krita', 'Krita', 'graphic-design', 'Krita Foundation', 'Professional digital painting application.', 'https://krita.org/', 'https://krita.org/en/download/', 'Free / Open source', 0, 0],
    ['inkscape', 'Inkscape', 'graphic-design', 'Inkscape Project', 'Vector graphics editor.', 'https://inkscape.org/', 'https://inkscape.org/release/', 'Free / Open source', 0, 0],
    ['blender', 'Blender', 'graphic-design', 'Blender Foundation', '3D creation suite: modeling, animation, rendering.', 'https://www.blender.org/', 'https://www.blender.org/download/', 'Free / Open source', 0, 0],
    ['obs-studio', 'OBS Studio', 'video-editing', 'OBS Project', 'Video recording and live streaming.', 'https://obsproject.com/', 'https://obsproject.com/download', 'Free / Open source', 0, 0],
    ['handbrake', 'HandBrake', 'video-editing', 'HandBrake Team', 'Open-source video transcoder.', 'https://handbrake.fr/', 'https://handbrake.fr/downloads.php', 'Free / Open source', 0, 0],
    ['vlc-media-player', 'VLC Media Player', 'audio-music', 'VideoLAN', 'Plays almost every audio and video format.', 'https://www.videolan.org/vlc/', 'https://www.videolan.org/vlc/download-windows.html', 'Free / Open source', 1, 0],
    ['audacity', 'Audacity', 'audio-music', 'Audacity Team', 'Multi-track audio editor and recorder.', 'https://www.audacityteam.org/', 'https://www.audacityteam.org/download/', 'Free / Open source', 0, 0],
    ['libreoffice', 'LibreOffice', 'productivity', 'The Document Foundation', 'Free office suite compatible with Microsoft formats.', 'https://www.libreoffice.org/', 'https://www.libreoffice.org/download/download-libreoffice/', 'Free / Open source', 1, 0],
    ['obsidian', 'Obsidian', 'productivity', 'Dynalist Inc.', 'Markdown knowledge base and note-taking app.', 'https://obsidian.md/', 'https://obsidian.md/download', 'Free for personal use', 0, 0],
    ['anki', 'Anki', 'education', 'Ankitects', 'Spaced-repetition flashcards for learning.', 'https://apps.ankiweb.net/', 'https://apps.ankiweb.net/', 'Free / Open source', 0, 0],
    ['7-zip', '7-Zip', 'compression', 'Igor Pavlov', 'File archiver with a high compression ratio.', 'https://www.7-zip.org/', 'https://www.7-zip.org/download.html', 'Free / Open source', 1, 0],
    ['winrar', 'WinRAR', 'compression', 'win.rar GmbH', 'Archive manager for RAR and ZIP files.', 'https://www.rarlab.com/', 'https://www.rarlab.com/download.htm', 'Trial / license', 0, 0],
    ['everything', 'Everything', 'file-management', 'voidtools', 'Instant file and folder search for Windows.', 'https://www.voidtools.com/', 'https://www.voidtools.com/downloads/', 'Free', 0, 0],
    ['powertoys', 'Microsoft PowerToys', 'windows-tools', 'Microsoft', 'Utilities to tune and streamline Windows.', 'https://learn.microsoft.com/windows/powertoys/', 'https://github.com/microsoft/PowerToys/releases', 'Free / Open source', 1, 0],
    ['sysinternals', 'Sysinternals Suite', 'system-utilities', 'Microsoft', 'Advanced system utilities and diagnostics.', 'https://learn.microsoft.com/sysinternals/', 'https://learn.microsoft.com/sysinternals/downloads/sysinternals-suite', 'Free', 0, 0],
    ['cpu-z', 'CPU-Z', 'system-utilities', 'CPUID', 'Hardware information utility.', 'https://www.cpuid.com/softwares/cpu-z.html', 'https://www.cpuid.com/softwares/cpu-z.html', 'Free', 0, 0],
    ['malwarebytes', 'Malwarebytes', 'security', 'Malwarebytes', 'Anti-malware scanner and protection.', 'https://www.malwarebytes.com/', 'https://www.malwarebytes.com/mwb-download', 'Free scan / paid protection', 0, 0],
    ['intel-dsa', 'Intel Driver & Support Assistant', 'drivers', 'Intel', 'Detects and updates Intel drivers.', 'https://www.intel.com/content/www/us/en/support/detect.html', 'https://www.intel.com/content/www/us/en/support/detect.html', 'Free', 0, 0],
    ['nvidia-drivers', 'NVIDIA Drivers', 'drivers', 'NVIDIA', 'Official GeForce graphics drivers.', 'https://www.nvidia.com/Download/index.aspx', 'https://www.nvidia.com/Download/index.aspx', 'Free', 0, 0],
    ['amd-drivers', 'AMD Drivers & Support', 'drivers', 'AMD', 'Official Radeon and chipset drivers.', 'https://www.amd.com/en/support', 'https://www.amd.com/en/support', 'Free', 0, 0],
    ['steam', 'Steam', 'gaming', 'Valve', 'Game store and library manager.', 'https://store.steampowered.com/about/', 'https://store.steampowered.com/about/', 'Free', 0, 0]
];
const COLLECTIONS = [
    { slug: 'essential-windows', en: 'Essential Windows Programs', ar: 'برامج ويندوز الأساسية', items: ['google-chrome', 'mozilla-firefox', '7-zip', 'vlc-media-player', 'notepad-plus-plus', 'powertoys', 'everything'] },
    { slug: 'best-programming', en: 'Best Programming Tools', ar: 'أفضل أدوات البرمجة', items: ['visual-studio-code', 'git-for-windows', 'python', 'nodejs', 'notepad-plus-plus'] },
    { slug: 'free-design', en: 'Best Free Design Software', ar: 'أفضل برامج التصميم المجانية', items: ['gimp', 'krita', 'inkscape', 'blender'] },
    { slug: 'office-tools', en: 'Must-Have Office Tools', ar: 'أدوات المكتب الأساسية', items: ['microsoft-word', 'microsoft-excel', 'microsoft-powerpoint', 'libreoffice', 'obsidian'] },
    { slug: 'new-this-month', en: 'New Software This Month', ar: 'برامج جديدة هذا الشهر', rule: 'new_this_month' },
    { slug: 'most-popular', en: 'Most Popular Applications', ar: 'التطبيقات الأكثر شعبية', rule: 'most_popular' },
    { slug: 'students', en: 'Recommended for Students', ar: 'موصى به للطلاب', items: ['libreoffice', 'anki', 'obsidian', 'microsoft-onenote', 'google-chrome'] },
    { slug: 'developers', en: 'Recommended for Developers', ar: 'موصى به للمطورين', items: ['visual-studio-code', 'git-for-windows', 'nodejs', 'python', 'powertoys'] }
];
function seed(db) {
    const hasData = db.prepare('SELECT COUNT(*) c FROM categories').get().c > 0;
    if (hasData)
        return;
    db.transaction(() => {
        const cat = db.prepare('INSERT INTO categories (slug,name_en,name_ar,icon,sort_order) VALUES (?,?,?,?,?)');
        CATEGORIES.forEach((c, i) => cat.run(c[0], c[1], c[2], c[3], i));
        const catId = (slug) => db.prepare('SELECT id FROM categories WHERE slug=?').get(slug).id;
        const sw = db.prepare(`INSERT INTO software (slug,name,category_id,publisher,short_desc,description,website_url,license,is_featured,is_office)
      VALUES (?,?,?,?,?,?,?,?,?,?)`);
        const ver = db.prepare(`INSERT INTO software_versions (software_id,version,release_date,release_notes,description,is_latest) VALUES (?,?,?,?,?,1)`);
        const link = db.prepare(`INSERT INTO download_links (version_id,label,url,kind,official_site,last_status) VALUES (?,?,?,?,?,'unchecked')`);
        for (const s of SOFTWARE) {
            const r = sw.run(s[0], s[1], catId(s[2]), s[3], s[4], `${s[4]} Downloads are provided through the official publisher page. Replace the sample link and version in the admin panel to match the release you want to publish.`, s[5], s[7], s[8], s[9]);
            const v = ver.run(r.lastInsertRowid, 'Latest', null, 'Sample entry. Set the exact version and release notes in the admin panel.', 'Official release from the publisher.');
            link.run(v.lastInsertRowid, 'Official download page', s[6], 'page', s[5]);
        }
        const col = db.prepare('INSERT INTO collections (slug,name_en,name_ar,rule,sort_order) VALUES (?,?,?,?,?)');
        const item = db.prepare('INSERT OR IGNORE INTO collection_items (collection_id,software_id,position) VALUES (?,?,?)');
        COLLECTIONS.forEach((c, i) => {
            const id = col.run(c.slug, c.en, c.ar, c.rule ?? null, i).lastInsertRowid;
            (c.items ?? []).forEach((slug, p) => {
                const s = db.prepare('SELECT id FROM software WHERE slug=?').get(slug);
                if (s)
                    item.run(id, s.id, p);
            });
        });
    })();
    if (!(0, db_1.getSetting)(db, 'allowed_domains'))
        (0, db_1.setSetting)(db, 'allowed_domains', JSON.stringify(exports.DEFAULT_ALLOWED_DOMAINS));
    (0, db_1.setSetting)(db, 'allow_any_domain', 'false');
    (0, db_1.setSetting)(db, 'brand', JSON.stringify({
        name: 'AHMED SOFTWARE HUB', tagline: 'Discover, download and manage your Windows software',
        about: 'AHMED SOFTWARE HUB is a software marketplace and management platform that links to official, legitimate publisher downloads.',
        developer: 'Ahmed', email: 'support@example.com', website: '', copyright: '© 2026 Ahmed. All rights reserved.'
    }));
}
