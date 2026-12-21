// Dedicated UI controller for "Đấu Trí 1v1 (20 ô)" mode.
// Handles all 4 core mechanics cleanly: Number Cards (1-6), Real vs Trap House, Blind Tax (5s), Skill Check (2s).

const TRAP_OPTIONS = [
  { id: 'steal', icon: '🧲', name: 'Hút Tiền', desc: 'Cướp 35% tiền' },
  { id: 'kick_go', icon: '🥾', name: 'Sút Bay', desc: 'Đá về Xuất Phát' },
  { id: 'lock_max', icon: '🔒', name: 'Khóa Bài', desc: 'Khóa lá lớn nhất 2 lượt' },
];

export class DuelUI {
  constructor({ overlayRoot, actionBar, statusBanner, send, fmt, getBoard, getMeta, getMeId, onHoverSpace }) {
    this.root = overlayRoot;
    this.actionBar = actionBar;
    this.statusBanner = statusBanner;
    this.send = send;
    this.fmt = fmt;
    this.getBoard = getBoard;
    this.getMeta = getMeta;
    this.getMeId = getMeId;
    this.onHoverSpace = onHoverSpace || (() => {});

    this.state = null;
    this.selectingTargetCard = null;
    this.showTrapChoices = false;
    this.lastBannerKey = null;
    this.taxTimer = null;
    this.skillRaf = null;
    this.skillSubmitted = false;
    this.skillMeta = null;
    this.skillStartPerf = 0;

    this._onKeyDown = (e) => {
      if (e.code === 'Space' && this.skillMeta && !this.skillSubmitted) {
        e.preventDefault();
        this._submitSkillCheckNow();
      }
    };
    window.addEventListener('keydown', this._onKeyDown);

    this.root.innerHTML = `
      <div id="duel-banner" class="duel-banner hidden"></div>
      <div id="duel-tax-modal" class="modal hidden" role="dialog" aria-modal="true">
        <div class="modal-backdrop"></div>
        <div class="modal-card duel-tax-card">
          <div class="auction-head">
            <span class="badge-live">⚖️ THUẾ BẮT BÀI MÙ</span>
            <span id="duel-tax-timer" class="auction-timer-text">5s</span>
          </div>
          <div class="auction-progress"><div id="duel-tax-progress" class="auction-progress-bar"></div></div>
          <h2 id="duel-tax-title" class="duel-modal-title">Hà Nội</h2>
          <p id="duel-tax-sub" class="duel-modal-sub"></p>
          <div id="duel-tax-options" class="duel-tax-options"></div>
          <p id="duel-tax-lock-status" class="muted-hint"></p>
        </div>
      </div>
      <div id="duel-skill-modal" class="modal hidden" role="dialog" aria-modal="true">
        <div class="modal-backdrop"></div>
        <div class="modal-card duel-skill-card">
          <div class="badge-live duel-badge-purple">⚡ SKILL CHECK 2 GIÂY</div>
          <h2 id="duel-skill-title" class="duel-modal-title">Búa Phá Nhà</h2>
          <p id="duel-skill-sub" class="duel-modal-sub">Canh kim vào vùng XANH để kích hoạt!</p>
          <div class="skill-bar-wrap">
            <div id="skill-green-zone" class="skill-green-zone"></div>
            <div id="skill-needle" class="skill-needle"></div>
          </div>
          <div id="duel-skill-countdown" class="duel-skill-countdown">Sẵn sàng...</div>
          <button id="btn-skill-hit" type="button" class="btn btn-plum btn-lg btn-block">⚡ CHỐT NHỊP! (Space)</button>
        </div>
      </div>
    `;

    this.bannerEl = this.root.querySelector('#duel-banner');
    this.taxModal = this.root.querySelector('#duel-tax-modal');
    this.skillModal = this.root.querySelector('#duel-skill-modal');
    this.skillHitBtn = this.root.querySelector('#btn-skill-hit');
    this.skillHitBtn.addEventListener('click', () => this._submitSkillCheckNow());
  }

  hideAll() {
    this.taxModal.classList.add('hidden');
    this.skillModal.classList.add('hidden');
    this.bannerEl.classList.add('hidden');
    this._stopTaxTimer();
    this._stopSkillLoop();
    this.selectingTargetCard = null;
    this.showTrapChoices = false;
  }

  _showBanner(text, tone = 'gold', ms = 2200) {
    this.bannerEl.textContent = text;
    this.bannerEl.className = `duel-banner tone-${tone}`;
    this.bannerEl.classList.remove('hidden');
    clearTimeout(this._bannerTimeout);
    this._bannerTimeout = setTimeout(() => {
      this.bannerEl.classList.add('hidden');
    }, ms);
  }

  render(state) {
    this.state = state;
    if (!state || state.mode !== 'duel20') {
      this.hideAll();
      return;
    }

    this._renderActionArea();
    this._renderBlindTaxModal();
    this._renderSkillCheckModal();
  }

  handleEvents(freshEvents) {
    if (!this.state || this.state.mode !== 'duel20') return;
    const meId = this.getMeId();
    const board = this.getBoard();
    const meta = this.getMeta();

    for (const ev of freshEvents) {
      if (ev.type === 'DUEL_CARDS_REVEALED') {
        const [p1, p2] = this.state.players;
        const c1 = ev.choices?.[p1?.id];
        const c2 = ev.choices?.[p2?.id];
        if (ev.collided) {
          window.soundFX?.collision?.();
          this._showBanner(`💥 ĐỤNG ĐẦU (${c1} = ${c2})! ĐỔI VỊ TRÍ!`, 'red', 2600);
        } else {
          window.soundFX?.cardFlip?.();
          this._showBanner(`🃏 Lật bài: ${p1?.name} (${c1}) · ${p2?.name} (${c2})`, 'gold', 2100);
        }
      } else if (ev.type === 'DUEL_TRAP_TRIGGERED') {
        window.soundFX?.trapBoom?.();
        const sp = board[ev.spaceId];
        this._showBanner(`💣 BẪY ${ev.icon || ''} ${sp?.shortName || ''}: ${ev.detail}`, 'red', 2900);
      } else if (ev.type === 'DUEL_TAX_RESOLVED') {
        const sp = board[ev.spaceId];
        const lLabel = meta?.taxTiers?.[ev.landlordTier]?.label || ev.landlordTier;
        if (ev.guessedRight) {
          window.soundFX?.skillSuccess?.();
          this._showBanner(`🎯 BẮT BÀI TRÚNG "${lLabel}" tại ${sp?.shortName || ''}! MIỄN PHÍ!`, 'green', 2800);
        } else {
          window.soundFX?.cash?.(ev.landlordId === meId);
          this._showBanner(`😵 TRƯỢT "${lLabel}" tại ${sp?.shortName || ''}! Trả 1,5x = ${this.fmt(ev.paid)}`, 'red', 2800);
        }
      } else if (ev.type === 'DUEL_SKILL_RESOLVED') {
        if (ev.hit) {
          window.soundFX?.skillSuccess?.();
          this._showBanner(`⚡ TRÚNG NHỊP! ${ev.detail}`, 'green', 2700);
        } else {
          window.soundFX?.skillFail?.();
          this._showBanner(`💥 TRƯỢT NHỊP! ${ev.detail}`, 'red', 2800);
        }
      }
    }
  }

  _setStatus(txt) {
    this.statusBanner.textContent = txt || '';
    this.statusBanner.classList.toggle('hidden', !txt);
  }

  _renderActionArea() {
    const s = this.state;
    const meId = this.getMeId();
    const me = s.players.find((p) => p.id === meId);
    const opp = s.players.find((p) => p.id !== meId);
    const board = this.getBoard();
    const meta = this.getMeta();

    this.actionBar.innerHTML = '';
    if (!me) return;

    if (s.phase === 'GAME_OVER') {
      this._setStatus(s.winReason || 'Trận Đấu Trí đã kết thúc!');
      return;
    }

    if (s.phase === 'BLIND_TAX') {
      this._setStatus('Đang đấu trí Thuế Bắt Bài Mù (5s)...');
      return;
    }

    if (s.phase === 'SKILL_CHECK') {
      const actor = s.players.find((p) => p.id === s.skillCheck?.playerId);
      this._setStatus(actor?.id === meId ? 'Canh thanh nhịp 2 giây!' : `${actor?.name || 'Đối thủ'} đang bấm Skill Check...`);
      return;
    }

    if (s.phase === 'BUY_OR_BUILD' && s.pendingBuy) {
      if (s.pendingBuy.playerId !== meId) {
        const actor = s.players.find((p) => p.id === s.pendingBuy.playerId);
        this._setStatus(`${actor?.name || 'Đối thủ'} đang quyết định xây nhà...`);
        return;
      }

      const sp = board[s.pendingBuy.spaceId];
      if (s.pendingBuy.mode === 'upgrade') {
        this._setStatus(`Nâng cấp ${sp.name} (cấp ${s.properties[sp.id].houses + 1}/3) · ${this.fmt(sp.houseCost)}`);
        const upBtn = this._btn(`🏗️ Nâng cấp ${this.fmt(sp.houseCost)}`, 'btn-plum', () => {
          this.send({ type: 'duel_buy_or_build', action: 'upgrade' });
        });
        upBtn.disabled = me.cash < sp.houseCost;
        this.actionBar.appendChild(upBtn);
        this.actionBar.appendChild(this._btn('Bỏ qua', 'btn-ghost btn-sm', () => {
          this.send({ type: 'duel_buy_or_build', action: 'skip' });
        }));
        return;
      }

      const trapsUsed = me.trapCount || 0;
      const canTrap = trapsUsed < 3 && me.cash >= sp.trapCost;
      this._setStatus(`${sp.name} · Thuê thật ${this.fmt(sp.baseRent)} · Bẫy của bạn: ${trapsUsed}/3`);

      if (this.showTrapChoices) {
        TRAP_OPTIONS.forEach((tr) => {
          const b = this._btn(`${tr.icon} ${tr.name} (${this.fmt(sp.trapCost)})`, 'btn-gold btn-sm', () => {
            this.showTrapChoices = false;
            this.send({ type: 'duel_buy_or_build', action: 'trap', trapType: tr.id });
          });
          b.title = tr.desc;
          this.actionBar.appendChild(b);
        });
        this.actionBar.appendChild(this._btn('← Quay lại', 'btn-ghost btn-sm', () => {
          this.showTrapChoices = false;
          this._renderActionArea();
        }));
        return;
      }

      const realBtn = this._btn(`🏠 Nhà Thật ${this.fmt(sp.price)}`, 'btn-plum', () => {
        this.send({ type: 'duel_buy_or_build', action: 'real' });
      });
      realBtn.disabled = me.cash < sp.price;
      this.actionBar.appendChild(realBtn);

      const trapBtn = this._btn(`💣 Nhà Bẫy ${this.fmt(sp.trapCost)}`, 'btn-gold', () => {
        this.showTrapChoices = true;
        this._renderActionArea();
      });
      trapBtn.disabled = !canTrap;
      trapBtn.title = trapsUsed >= 3 ? 'Đã đạt tối đa 3 Nhà Bẫy' : 'Xây giả dạng y hệt nhà thật!';
      this.actionBar.appendChild(trapBtn);

      this.actionBar.appendChild(this._btn('Bỏ qua', 'btn-ghost btn-sm', () => {
        this.send({ type: 'duel_buy_or_build', action: 'skip' });
      }));
      return;
    }

    // ===== PHASE: CHOOSE_CARD =====
    this.showTrapChoices = false;
    const oppUsed = opp?.usedCards?.length ? opp.usedCards.join(', ') : 'Chưa đánh';

    if (this.selectingTargetCard) {
      const cardEntry = this.selectingTargetCard;
      const cardMeta = meta?.sabotageCards?.[cardEntry.id];
      const targets = Object.entries(s.properties)
        .filter(([, pr]) => pr.ownerId === opp?.id && (cardMeta.needsTarget === 'enemy_property' || pr.houses < 3))
        .map(([sid]) => board[Number(sid)])
        .filter(Boolean);

      this._setStatus(`Chọn ô đất đối thủ để tung ${cardMeta.icon} ${cardMeta.name}:`);
      targets.forEach((sp) => {
        const b = this._btn(`${sp.shortName}`, 'btn-gold btn-sm', () => {
          this.selectingTargetCard = null;
          this.send({ type: 'duel_start_sabotage', cardUid: cardEntry.uid, targetSpaceId: sp.id });
        });
        b.addEventListener('pointerenter', () => this.onHoverSpace(sp.id));
        b.addEventListener('pointerleave', () => this.onHoverSpace(null));
        this.actionBar.appendChild(b);
      });
      this.actionBar.appendChild(this._btn('Hủy', 'btn-ghost btn-sm', () => {
        this.selectingTargetCard = null;
        this.onHoverSpace(null);
        this._renderActionArea();
      }));
      return;
    }

    if (me.moveLocked) {
      this._setStatus(`Đã chốt lá số ${me.myMoveChoice}! Chờ ${opp?.name || 'đối thủ'} lật bài...`);
    } else {
      const lockTxt = me.lockedCard ? ` · Khóa lá ${me.lockedCard} (${me.lockTurns} lượt)` : '';
      this._setStatus(`Chọn bài bước đi · Đối thủ đã đánh: ${oppUsed}${lockTxt}`);
    }

    // Main dock wrapper with 1-6 cards + sabotage tray
    const deckRow = document.createElement('div');
    deckRow.className = 'duel-deck-row';

    for (let num = 1; num <= 6; num += 1) {
      const inHand = (me.hand || []).includes(num);
      const isLockedCard = me.lockedCard === num;
      const isPicked = me.myMoveChoice === num;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `duel-num-card ${isPicked ? 'picked' : ''} ${!inHand ? 'used' : ''} ${isLockedCard ? 'locked' : ''}`;
      btn.innerHTML = `<span class="dnc-num">${num}</span><span class="dnc-sub">${isLockedCard ? '🔒' : isPicked ? '✓' : inHand ? 'bước' : 'đã ra'}</span>`;
      btn.disabled = !inHand || isLockedCard || me.moveLocked;
      const destId = (me.position + num) % board.length;
      if (board[destId]) btn.title = `Đi ${num} bước → ${board[destId].name}`;
      btn.addEventListener('pointerenter', () => {
        if (!btn.disabled) this.onHoverSpace(destId);
      });
      btn.addEventListener('pointerleave', () => this.onHoverSpace(null));
      btn.addEventListener('click', () => {
        this.onHoverSpace(null);
        this.send({ type: 'duel_pick_card', card: num });
      });
      deckRow.appendChild(btn);
    }

    // Sabotage cards tray
    const sabCards = me.sabotageCards || [];
    if (sabCards.length > 0 && !me.moveLocked) {
      const sep = document.createElement('div');
      sep.className = 'duel-deck-sep';
      deckRow.appendChild(sep);

      sabCards.forEach((sc) => {
        const cm = meta?.sabotageCards?.[sc.id];
        if (!cm) return;
        const hasTarget = !cm.needsTarget || Object.values(s.properties).some(
          (pr) => pr.ownerId === opp?.id && (cm.needsTarget === 'enemy_property' || pr.houses < 3),
        );
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'duel-sab-btn';
        btn.disabled = !hasTarget;
        btn.title = `${cm.name}: ${cm.desc}`;
        btn.innerHTML = `<span>${cm.icon}</span><small>${cm.id === 'bomb' ? 'Bom' : cm.id === 'demolish' ? 'Phá' : 'Cướp'}</small>`;
        btn.addEventListener('click', () => {
          if (cm.needsTarget) {
            this.selectingTargetCard = sc;
            this._renderActionArea();
          } else {
            this.send({ type: 'duel_start_sabotage', cardUid: sc.uid, targetSpaceId: null });
          }
        });
        deckRow.appendChild(btn);
      });
    }

    this.actionBar.appendChild(deckRow);
  }

  _stopTaxTimer() {
    if (this.taxTimer) {
      clearInterval(this.taxTimer);
      this.taxTimer = null;
    }
  }

  _renderBlindTaxModal() {
    this._stopTaxTimer();
    const s = this.state;
    if (s.phase !== 'BLIND_TAX' || !s.blindTax) {
      this.taxModal.classList.add('hidden');
      return;
    }

    const bt = s.blindTax;
    const meId = this.getMeId();
    const sp = this.getBoard()[bt.spaceId];
    const isLandlord = meId === bt.landlordId;
    const isGuest = meId === bt.guestId;
    const meta = this.getMeta();

    this.taxModal.querySelector('#duel-tax-title').textContent = sp?.name || 'Đất đối thủ';
    this.taxModal.querySelector('#duel-tax-sub').textContent = isLandlord
      ? `Bạn là CHỦ ĐẤT! Đặt mức thuế bí mật (đoán trượt khách trả 1,5x · bắt trúng bạn mất 1 cấp nhà!)`
      : `Bạn là KHÁCH! Đoán đúng mức chủ chọn → MIỄN PHÍ & hạ 1 cấp nhà chủ!`;

    const optsEl = this.taxModal.querySelector('#duel-tax-options');
    optsEl.innerHTML = '';
    const tiers = ['light', 'normal', 'gouge'];
    tiers.forEach((tid) => {
      const t = meta?.taxTiers?.[tid] || { label: tid, icon: '⚖️', mult: 1 };
      const amt = Math.round((bt.baseRent * t.mult) / 10) * 10;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `duel-tax-btn tier-${tid} ${bt.myChoice === tid ? 'selected' : ''}`;
      btn.disabled = Boolean(bt.myChoice) || (!isLandlord && !isGuest);
      btn.innerHTML = `
        <span class="dt-icon">${t.icon}</span>
        <strong>${t.label}</strong>
        <small>${this.fmt(amt)} (trượt: ${this.fmt(Math.round((amt * 1.5) / 10) * 10)})</small>
      `;
      btn.addEventListener('click', () => this.send({ type: 'duel_pick_tax', tier: tid }));
      optsEl.appendChild(btn);
    });

    const oppLocked = isLandlord ? bt.guestLocked : bt.landlordLocked;
    this.taxModal.querySelector('#duel-tax-lock-status').textContent = bt.myChoice
      ? (oppLocked ? 'Đang lật kết quả...' : 'Đã chốt! Chờ đối thủ chọn...')
      : (oppLocked ? 'Đối thủ đã chốt — nhanh tay lên!' : 'Cả hai đều đang suy nghĩ...');

    const updateTimer = () => {
      const left = Math.max(0, bt.endsAt - Date.now());
      this.taxModal.querySelector('#duel-tax-timer').textContent = `${Math.ceil(left / 1000)}s`;
      this.taxModal.querySelector('#duel-tax-progress').style.width = `${Math.min(100, (left / 5500) * 100)}%`;
    };
    updateTimer();
    this.taxTimer = setInterval(updateTimer, 100);
    this.taxModal.classList.remove('hidden');
  }

  _stopSkillLoop() {
    if (this.skillRaf) {
      cancelAnimationFrame(this.skillRaf);
      this.skillRaf = null;
    }
    this.skillMeta = null;
  }

  _renderSkillCheckModal() {
    const s = this.state;
    if (s.phase !== 'SKILL_CHECK' || !s.skillCheck) {
      this._stopSkillLoop();
      this.skillModal.classList.add('hidden');
      return;
    }

    const sc = s.skillCheck;
    const isActor = sc.playerId === this.getMeId();
    const cardMeta = this.getMeta()?.sabotageCards?.[sc.cardId] || { name: 'Thẻ phá hoại', icon: '⚡' };
    const sp = sc.targetSpaceId !== null ? this.getBoard()[sc.targetSpaceId] : null;

    this.skillModal.querySelector('#duel-skill-title').textContent = `${cardMeta.icon} ${cardMeta.name}${sp ? ` → ${sp.shortName}` : ''}`;
    this.skillModal.querySelector('#duel-skill-sub').textContent = isActor
      ? 'Bấm Space hoặc nút bên dưới khi kim chạm vùng XANH!'
      : 'Đối thủ đang thực hiện Skill Check 2 giây — hồi hộp chờ xem!';

    const zoneEl = this.skillModal.querySelector('#skill-green-zone');
    zoneEl.style.left = `${sc.zoneStart * 100}%`;
    zoneEl.style.width = `${sc.zoneWidth * 100}%`;

    this.skillHitBtn.classList.toggle('hidden', !isActor);
    this.skillHitBtn.disabled = !isActor;

    const sig = `${sc.playerId}|${sc.cardId}|${sc.endsAt}`;
    if (this.skillMeta?.sig !== sig) {
      this._stopSkillLoop();
      this.skillMeta = { ...sc, sig, currentPos: 0 };
      this.skillSubmitted = false;
      this.skillStartPerf = performance.now();

      const needleEl = this.skillModal.querySelector('#skill-needle');
      const cdEl = this.skillModal.querySelector('#duel-skill-countdown');
      const tick = (now) => {
        if (!this.skillMeta) return;
        const elapsed = now - this.skillStartPerf;
        if (elapsed < sc.leadInMs) {
          needleEl.style.left = '0%';
          cdEl.textContent = `Chuẩn bị... ${((sc.leadInMs - elapsed) / 1000).toFixed(1)}s`;
          this.skillHitBtn.disabled = true;
          this.skillRaf = requestAnimationFrame(tick);
          return;
        }
        const activeElapsed = elapsed - sc.leadInMs;
        const p = Math.min(1, activeElapsed / sc.durationMs);
        this.skillMeta.currentPos = p;
        needleEl.style.left = `${p * 100}%`;
        cdEl.textContent = `${Math.max(0, (sc.durationMs - activeElapsed) / 1000).toFixed(1)}s`;
        this.skillHitBtn.disabled = !isActor || this.skillSubmitted;

        if (p < 1 && !this.skillSubmitted) {
          this.skillRaf = requestAnimationFrame(tick);
        } else if (isActor && !this.skillSubmitted) {
          this.skillSubmitted = true;
          this.send({ type: 'duel_skill_result', position: -1 });
        }
      };
      this.skillRaf = requestAnimationFrame(tick);
    }

    this.skillModal.classList.remove('hidden');
  }

  _submitSkillCheckNow() {
    if (!this.skillMeta || this.skillSubmitted || this.skillMeta.playerId !== this.getMeId()) return;
    if (performance.now() - this.skillStartPerf < this.skillMeta.leadInMs) return;
    this.skillSubmitted = true;
    this.skillHitBtn.disabled = true;
    this.send({ type: 'duel_skill_result', position: this.skillMeta.currentPos });
  }

  _btn(label, cls, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn ${cls}`;
    b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    this._stopTaxTimer();
    this._stopSkillLoop();
  }
}
