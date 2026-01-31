document.addEventListener("DOMContentLoaded", function() {
    
    // 初始化基础信息
    document.title = CONFIG.title;
    document.getElementById('landing-title').innerText = CONFIG.title;
    document.getElementById('book-title').innerText = CONFIG.coverTitle;
    document.getElementById('book-subtitle').innerText = CONFIG.coverSubtitle;

    // --- 1. Bmob 初始化 ---
    if (CONFIG.bmob.secretKey) {
        try {
            Bmob.initialize(CONFIG.bmob.secretKey, CONFIG.bmob.apiSecurityCode);
            loadMessagesToFeed();
            loadVotes();
        } catch (e) { console.error("Bmob error:", e); }
    }

    // --- 2. 检查回头客 ---
    const hasVisited = localStorage.getItem('visited_memory_book');
    const btnSkip = document.getElementById('btn-skip');
    if (hasVisited) btnSkip.style.display = 'block';

    // --- 3. 生成照片页 ---
    const bookEl = document.getElementById('book');
    const coverPage = bookEl.querySelector('.cover'); 
    
    let photoList = (CONFIG.photoNames && CONFIG.photoNames.length > 0) ? CONFIG.photoNames : [];
    if (photoList.length === 0) {
        for (let i = 1; i <= CONFIG.photoCount; i++) photoList.push(`${i}.jpeg`);
    }

    photoList.forEach((fileName, index) => {
        const pageDiv = document.createElement('div');
        pageDiv.className = 'page paper';
        const rotate = (Math.random() * 6 - 3).toFixed(1) + 'deg'; 
        pageDiv.innerHTML = `
            <div class="page-content">
                <div class="photo-frame" style="transform: rotate(${rotate})">
                    <img src="content/photos/${fileName}" loading="lazy" alt="Memory">
                    <div class="photo-caption">Memory #${index+1}</div>
                </div>
            </div>`;
        coverPage.insertAdjacentElement('afterend', pageDiv);
    });

    // --- 4. 音乐逻辑 ---
    const bgm = document.getElementById('bgm');
    const musicControl = document.getElementById('music-control');
    let currentMusicIndex = 0;

    function playNextSong() {
        if (!CONFIG.musicList || CONFIG.musicList.length === 0) return;
        bgm.src = `content/music/${CONFIG.musicList[currentMusicIndex]}`;
        bgm.play().catch(e => console.warn("等待交互"));
        currentMusicIndex = (currentMusicIndex + 1) % CONFIG.musicList.length;
    }
    bgm.addEventListener('ended', playNextSong);
    musicControl.addEventListener('click', () => {
        if (bgm.paused) { bgm.play(); musicControl.classList.add('playing'); } 
        else { bgm.pause(); musicControl.classList.remove('playing'); }
    });

    // --- 5. 按钮逻辑 ---
    document.getElementById('btn-enter').addEventListener('click', () => enterBook(false));
    btnSkip.addEventListener('click', () => enterBook(true));

    function enterBook(skipToMail) {
        localStorage.setItem('visited_memory_book', 'true');
        
        document.getElementById('start-screen').style.opacity = 0;
        setTimeout(() => document.getElementById('start-screen').style.display = 'none', 500);
        
        document.querySelector('.book-container').style.display = 'flex';
        musicControl.style.display = 'flex';
        playNextSong();
        
        initFlipBook(skipToMail);
    }

    // --- 6. 翻页书初始化 (智能适配版) ---
    function initFlipBook(skipToMail) {
        // 🔴 关键：自动检测是不是手机 (屏幕宽度 < 768)
        const isMobile = window.innerWidth < 768;

        window.pageFlipObj = new St.PageFlip(document.getElementById('book'), {
            // 如果是手机，强制用单页(portrait)；电脑用双页
            usePortrait: isMobile ? true : false, 

            // 尺寸根据设备变化
            width: isMobile ? 350 : 550,  
            height: isMobile ? 550 : 800, 

            // 限制范围
            size: "stretch",
            minWidth: 300,
            maxWidth: isMobile ? 600 : 3000, 
            minHeight: 400,
            maxHeight: isMobile ? 800 : 2500,

            maxShadowOpacity: 0.5, 
            showCover: true, 
            mobileScrollSupport: false,
            autoSize: true
        });
        
        window.pageFlipObj.loadFromHTML(document.querySelectorAll('.page'));

        if (skipToMail) {
            setTimeout(() => {
                const total = window.pageFlipObj.getPageCount();
                if(total > 3) window.pageFlipObj.flip(total - 3);
            }, 500);
        }
    }

    // --- 7. 防误触 ---
    setTimeout(() => {
        const interactiveElements = document.querySelectorAll('textarea, button, .action-btn, .vote-btn, .close-feed');
        interactiveElements.forEach(el => {
            el.addEventListener('mousedown', e => e.stopPropagation());
            el.addEventListener('touchstart', e => e.stopPropagation());
            el.addEventListener('click', e => e.stopPropagation());
            el.addEventListener('focus', e => e.stopPropagation());
        });
    }, 1000);
});

// --- 业务功能函数 ---

window.openLetterFeed = function() {
    document.getElementById('feed-modal').style.display = 'flex';
    loadMessagesToFeed();
}

window.closeLetterFeed = function() {
    document.getElementById('feed-modal').style.display = 'none';
    if (window.pageFlipObj) window.pageFlipObj.flipNext(); 
}

window.submitLetter = function() {
    if (!CONFIG.bmob.secretKey) return alert("未配置数据库");
    
    const input = document.getElementById('letter-input');
    const text = input.value.trim();
    if (!text) return alert("请先写点什么...");

    const query = Bmob.Query('Letters');
    query.set("content", text);
    query.save().then(res => {
        alert("投递成功！💌");
        input.value = '';
        localStorage.setItem('visited_memory_book', 'true');
        openLetterFeed(); 
    }).catch(err => {
        alert("发送失败：" + err);
    });
}

function loadMessagesToFeed() {
    if (!CONFIG.bmob.secretKey) return;
    const query = Bmob.Query("Letters");
    query.order("-createdAt"); 
    query.limit(50);
    query.find().then(res => {
        const container = document.getElementById('feed-container');
        container.innerHTML = '';
        if (res.length === 0) {
            container.innerHTML = '<div class="feed-card"><div class="feed-content-paper">还没有信件，做第一个吧！</div></div>';
            return;
        }
        res.forEach(item => {
            const date = new Date(item.createdAt);
            const timeStr = `${date.getMonth()+1}月${date.getDate()}日`;
            const card = document.createElement('div');
            card.className = 'feed-card';
            card.innerHTML = `
                <div class="feed-content-paper">
                    ${item.content}
                    <div class="feed-time">${timeStr}</div>
                </div>`;
            container.appendChild(card);
        });
    });
}

window.vote = function(type) {
    if (!CONFIG.bmob.secretKey) return alert("未配置数据库");
    const query = Bmob.Query("Votes");
    query.find().then(res => {
        if (res.length === 0) {
            const q2 = Bmob.Query("Votes");
            q2.set("yes", 0); q2.set("no", 0);
            q2.save().then(() => vote(type)); 
        } else {
            const objectId = res[0].objectId;
            const q3 = Bmob.Query("Votes");
            q3.get(objectId).then(obj => {
                let current = obj[type] || 0;
                obj.set(type, current + 1);
                obj.save().then(() => {
                    alert("投票成功！");
                    loadVotes();
                });
            });
        }
    });
}

window.loadVotes = function() {
    if (!CONFIG.bmob.secretKey) return;
    const query = Bmob.Query("Votes");
    query.find().then(res => {
        if (res.length > 0) {
            document.getElementById('count-yes').innerText = res[0].yes || 0;
            document.getElementById('count-no').innerText = res[0].no || 0;
        }
    });
}