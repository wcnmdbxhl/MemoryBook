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
            // 页面加载时不急着拉取，等点开弹窗再拉取，节省流量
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
        // 自动检测是不是手机 (屏幕宽度 < 768)
        const isMobile = window.innerWidth < 768;

        window.pageFlipObj = new St.PageFlip(document.getElementById('book'), {
            usePortrait: isMobile ? true : false, // 手机单页，电脑双页
            width: isMobile ? 350 : 550,  
            height: isMobile ? 550 : 800, 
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

// --- 业务功能函数 (已修复加载提示) ---

// 1. 打开弹窗：强制刷新数据
window.openLetterFeed = function() {
    document.getElementById('feed-modal').style.display = 'flex';
    loadMessagesToFeed(); // 关键：打开时立即加载
}

// 2. 关闭弹窗：翻到下一页
window.closeLetterFeed = function() {
    document.getElementById('feed-modal').style.display = 'none';
    if (window.pageFlipObj) window.pageFlipObj.flipNext(); 
}

// 3. 提交信件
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
        openLetterFeed(); // 投完直接看，会自动触发 loadMessagesToFeed
    }).catch(err => {
        alert("发送失败：" + err);
    });
}

// 4. 加载信件 (核心修改：增加 Loading 状态)
function loadMessagesToFeed() {
    if (!CONFIG.bmob.secretKey) return;
    
    const container = document.getElementById('feed-container');
    
    // A. 先显示加载提示，避免屏幕一片黑
    container.innerHTML = '<div style="color:#ddd; text-align:center; padding:80px 20px; font-size:1.1rem; line-height:2;">📡 正在接收云端信号...<br><span style="font-size:0.8rem; color:#888;">(如长时间未显示，请检查网络)</span></div>';

    const query = Bmob.Query("Letters");
    query.order("-createdAt"); 
    query.limit(50);
    
    query.find().then(res => {
        container.innerHTML = ''; // 清空提示
        
        if (res.length === 0) {
            container.innerHTML = '<div class="feed-card"><div class="feed-content-paper">还没有信件，做第一个吧！</div></div>';
            return;
        }
        
        res.forEach(item => {
            // 时间容错
            let timeStr = "刚刚";
            if(item.createdAt) {
                const date = new Date(item.createdAt);
                timeStr = `${date.getMonth()+1}月${date.getDate()}日`;
            }
            // 内容容错
            const content = item.content || "（空白信件）";

            const card = document.createElement('div');
            card.className = 'feed-card';
            card.innerHTML = `
                <div class="feed-content-paper">
                    ${content}
                    <div class="feed-time">${timeStr}</div>
                </div>`;
            container.appendChild(card);
        });
    }).catch(err => {
        // B. 错误处理：显示重试按钮
        console.error(err);
        container.innerHTML = `<div style="color:white; text-align:center; padding:80px 20px;">
            ❌ 加载失败<br>
            <span style="font-size:0.8rem; color:#aaa;">${err.error || "网络连接不稳定"}</span>
            <br><br>
            <button onclick="loadMessagesToFeed()" style="padding:8px 20px; border-radius:5px; border:none; background:#f4e4bc; color:#333;">点击重试</button>
        </div>`;
    });
}

// 5. 投票逻辑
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

// 6. 加载票数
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
