(function () {
  'use strict';

  const S = () => window.State;

  const SNIPPETS = {
    common: [
      {
        title: '幂 · 根式 · 分数',
        items: [
          { label: 'x²', html: 'x<sup>2</sup>', title: '平方' },
          { label: 'x³', html: 'x<sup>3</sup>', title: '立方' },
          { label: 'xⁿ', html: 'x<sup class="slot" data-exit="1">□</sup>', title: 'n 次幂' },
          { label: '√', html: '<span class="sqrt"><span class="slot">□</span></span>', title: '根号' },
          { label: 'ⁿ√', html: '<sup class="slot">□</sup>√<span class="slot">□</span>', title: 'n 次根' },
          { label: 'a/b', html: '<span class="frac"><span class="num slot">□</span><span class="den slot">□</span></span>', title: '分数' },
          { label: 'aᵇ', html: 'a<sup class="slot" data-exit="1">□</sup>', title: '一般幂' }
        ]
      },
      {
        title: '积分 · 极限 · 求和',
        items: [
          { label: '∫', html: '∫', title: '积分号' },
          { label: '∫ₐᵇ', html: '∫<sub class="slot">□</sub><sup class="slot">□</sup>', title: '定积分上下限' },
          { label: '∫dx', html: '∫ <span class="slot">□</span> d<span class="slot">x</span>', title: '积分式' },
          { label: 'lim', html: 'lim<sub class="slot">□</sub>', title: '极限' },
          { label: 'Σ', html: 'Σ<sub class="slot">□</sub><sup class="slot">□</sup>', title: '求和' },
          { label: 'Π', html: 'Π<sub class="slot">□</sub><sup class="slot">□</sup>', title: '连乘' },
          { label: 'n!', html: 'n!', title: '阶乘' }
        ]
      },
      {
        title: '对数 · 导数 · 其他',
        items: [
          { label: 'log', html: 'log<sub class="slot">□</sub>', title: '对数' },
          { label: 'ln', html: 'ln', title: '自然对数' },
          { label: 'lg', html: 'lg', title: '常用对数' },
          { label: 'd/dx', html: '<span class="frac"><span class="num">d</span><span class="den">d x</span></span>', title: '导数' },
          { label: '∂', html: '∂', title: '偏导符号' },
          { label: '△', html: '△ABC', title: '三角形' },
          { label: '∞', html: '∞', title: '无穷' },
          { label: '→', html: '→', title: '箭头' },
          { label: '≤', html: '≤', title: '小于等于' },
          { label: '≥', html: '≥', title: '大于等于' },
          { label: '≠', html: '≠', title: '不等于' },
          { label: '±', html: '±', title: '正负' },
          { label: '×', html: '×', title: '乘号' },
          { label: '÷', html: '÷', title: '除号' },
          { label: '∴', html: '∴', title: '所以' },
          { label: '∵', html: '∵', title: '因为' },
          { label: '∠', html: '∠', title: '角' },
          { label: '⊥', html: '⊥', title: '垂直' },
          { label: '∥', html: '∥', title: '平行' },
          { label: '( )', html: '( <span class="slot">□</span> )', title: '小括号' },
          { label: '[ ]', html: '[ <span class="slot">□</span> ]', title: '中括号' }
        ]
      }
    ],
    scripts: [
      {
        title: '上角标（也可用次幂）',
        items: [
          { label: 'x²', html: 'x<sup>2</sup>', title: '平方 / 上角标 2' },
          { label: 'x³', html: 'x<sup>3</sup>', title: '立方 / 上角标 3' },
          { label: 'xⁿ', html: 'x<sup class="slot" data-exit="1">□</sup>', title: '上角标 / n 次幂' },
          { label: 'aᵇ', html: 'a<sup class="slot" data-exit="1">□</sup>', title: 'a 的上角标' },
          { label: '上标', html: '<sup class="slot">□</sup>', title: '通用上角标' }
        ]
      },
      {
        title: '下角标',
        items: [
          { label: 'xₙ', html: 'x<sub class="slot" data-exit="1">n</sub>', title: 'x 下标 n' },
          { label: 'aₙ', html: 'a<sub class="slot" data-exit="1">n</sub>', title: 'a 下标 n' },
          { label: 'xₙ₊₁', html: 'x<sub class="slot">n+1</sub>', title: 'x 下标 n+1' },
          { label: 'Aᵢⱼ', html: 'A<sub class="slot">i,j</sub>', title: 'A 下标 i,j' },
          { label: 'aₖ', html: 'a<sub class="slot" data-exit="1">k</sub>', title: 'a 下标 k' },
          { label: '下标', html: '<sub class="slot">□</sub>', title: '通用下角标' }
        ]
      },
      {
        title: '上下组合',
        items: [
          { label: 'xᵢ²', html: 'x<sub class="slot">i</sub><sup class="slot">2</sup>', title: 'x 下标 i，上标 2' },
          { label: 'aₙᵏ', html: 'a<sub class="slot">n</sub><sup class="slot">k</sup>', title: 'a 下标 n，上标 k' }
        ]
      }
    ],
    greek: [
      {
        title: '小写希腊字母',
        items: 'α β γ δ ε ζ η θ ι κ λ μ ν ξ ο π ρ σ τ υ φ χ ψ ω'.split(' ').map((ch) => ({ label: ch, html: ch, title: ch }))
      },
      {
        title: '大写希腊字母',
        items: 'Γ Δ Θ Λ Ξ Π Σ Φ Ψ Ω'.split(' ').map((ch) => ({ label: ch, html: ch, title: ch }))
      }
    ],
    matrix: [
      {
        title: '矩阵模板',
        items: [
          { label: '2×2', html: '<span class="matrix"><span class="m-bracket">[</span><span class="m-grid" style="grid-template-columns:repeat(2,auto)"><span class="m-cell slot">□</span><span class="m-cell slot">□</span><span class="m-cell slot">□</span><span class="m-cell slot">□</span></span><span class="m-bracket">]</span></span>', title: '2×2 矩阵' },
          { label: '3×3', html: '<span class="matrix"><span class="m-bracket">[</span><span class="m-grid" style="grid-template-columns:repeat(3,auto)"><span class="m-cell slot">□</span><span class="m-cell slot">□</span><span class="m-cell slot">□</span><span class="m-cell slot">□</span><span class="m-cell slot">□</span><span class="m-cell slot">□</span><span class="m-cell slot">□</span><span class="m-cell slot">□</span><span class="m-cell slot">□</span></span><span class="m-bracket">]</span></span>', title: '3×3 矩阵' },
          { label: '|2×2|', html: '<span class="matrix"><span class="m-bracket">|</span><span class="m-grid" style="grid-template-columns:repeat(2,auto)"><span class="m-cell slot">□</span><span class="m-cell slot">□</span><span class="m-cell slot">□</span><span class="m-cell slot">□</span></span><span class="m-bracket">|</span></span>', title: '2 阶行列式' },
          { label: '|3×3|', html: '<span class="matrix"><span class="m-bracket">|</span><span class="m-grid" style="grid-template-columns:repeat(3,auto)"><span class="m-cell slot">□</span><span class="m-cell slot">□</span><span class="m-cell slot">□</span><span class="m-cell slot">□</span><span class="m-cell slot">□</span><span class="m-cell slot">□</span><span class="m-cell slot">□</span><span class="m-cell slot">□</span><span class="m-cell slot">□</span></span><span class="m-bracket">|</span></span>', title: '3 阶行列式' }
        ]
      },
      {
        title: '矩阵符号',
        items: [
          { label: 'A*', html: 'A<sup>*</sup>', title: '伴随矩阵' },
          { label: 'Aᵀ', html: 'A<sup>T</sup>', title: '转置' },
          { label: 'A⁻¹', html: 'A<sup>−1</sup>', title: '逆矩阵' },
          { label: 'E', html: 'E', title: '单位矩阵' },
          { label: 'r(A)', html: 'r(A)', title: '矩阵的秩' },
          { label: '|A|', html: '|A|', title: '行列式' },
          { label: 'Aᵏ', html: 'A<sup class="slot">□</sup>', title: '矩阵幂' }
        ]
      }
    ],
    set: [
      {
        title: '数集',
        items: [
          { label: 'ℝ', html: 'ℝ', title: '实数集' },
          { label: 'ℚ', html: 'ℚ', title: '有理数集' },
          { label: 'ℤ', html: 'ℤ', title: '整数集' },
          { label: 'ℕ', html: 'ℕ', title: '自然数集' },
          { label: 'ℂ', html: 'ℂ', title: '复数集' },
          { label: '∈', html: '∈', title: '属于' },
          { label: '∉', html: '∉', title: '不属于' }
        ]
      },
      {
        title: '集合运算 · 逻辑',
        items: [
          { label: '⊂', html: '⊂', title: '真包含' },
          { label: '⊆', html: '⊆', title: '包含于' },
          { label: '⊃', html: '⊃', title: '包含' },
          { label: '∪', html: '∪', title: '并集' },
          { label: '∩', html: '∩', title: '交集' },
          { label: '∅', html: '∅', title: '空集' },
          { label: '∀', html: '∀', title: '任意' },
          { label: '∃', html: '∃', title: '存在' },
          { label: '⇒', html: '⇒', title: '推出' },
          { label: '⇔', html: '⇔', title: '等价' }
        ]
      },
      {
        title: '组合 · 排列',
        items: [
          { label: 'C', html: 'C<span class="comb"><span class="top slot">□</span><span class="bottom slot">□</span></span>', title: '组合数 C：上面 k，下面 n' },
          { label: 'A', html: 'A<span class="comb"><span class="top slot">□</span><span class="bottom slot">□</span></span>', title: '排列数 A：上面 k，下面 n' },
          { label: 'Cₙᵏ', html: 'C<sub class="slot">n</sub><sup class="slot">k</sup>', title: '组合数简写' },
          { label: 'n!', html: 'n!', title: '阶乘' }
        ]
      }
    ]
  };

  const RichEditor = {
    active: null,
    lastRange: null,
    currentTab: 'common',
    padOpen: false,
    slotCounter: 0,

    init() {
      this.buildPad();
      this.bindFocus();
      this.bindPadDrag();
      document.getElementById('fp-close').addEventListener('click', () => this.closePad());
      document.getElementById('fp-tabs').addEventListener('click', (event) => {
        const tab = event.target.closest('.fp-tab');
        if (!tab) return;
        this.currentTab = tab.dataset.tab;
        document.querySelectorAll('.fp-tab').forEach((el) => el.classList.toggle('active', el === tab));
        this.renderPadBody();
      });
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && this.padOpen) this.closePad();
      });
      document.addEventListener('paste', (event) => this.handlePaste(event));
      document.addEventListener('beforeinput', (event) => this.handleBeforeInput(event));
      document.addEventListener('keydown', (event) => this.handleScriptKeydown(event));
      document.addEventListener('keydown', (event) => this.handleSlotKeydown(event));
      document.addEventListener('keyup', (event) => this.handleScriptKeyup(event));
      document.addEventListener('compositionend', (event) => this.handleCompositionEnd(event));
      document.addEventListener('input', (event) => {
        const editor = event.target.closest && event.target.closest('.rich-editor[contenteditable="true"]');
        if (!editor) return;
        this.exitScriptAfterSpace(editor);
        this.cleanupEmptyScripts(editor);
        if (!event.isComposing) setTimeout(() => this.normalizeEditorFormatting(editor), 0);
      });
      document.addEventListener('click', (event) => this.handleJumpClick(event));
      document.addEventListener('click', (event) => this.handleSlotClick(event));
    },

    bindFocus() {
      document.addEventListener('focusin', (event) => {
        const editor = event.target.closest && event.target.closest('.rich-editor[contenteditable="true"]');
        if (!editor) return;
        this.active = editor;
      });
      document.addEventListener('selectionchange', () => {
        const selection = window.getSelection();
        if (!selection || !selection.rangeCount) return;
        const range = selection.getRangeAt(0);
        if (this.active && this.active.contains(range.commonAncestorContainer)) {
          this.lastRange = range.cloneRange();
        }
      });
    },

    saveSelection() {
      const selection = window.getSelection();
      if (!selection || !selection.rangeCount) return;
      const range = selection.getRangeAt(0);
      if (this.active && this.active.contains(range.commonAncestorContainer)) {
        this.lastRange = range.cloneRange();
      }
    },

    restoreSelection() {
      if (!this.active || !this.active.isConnected) return null;
      const selection = window.getSelection();
      if (this.lastRange && this.active.contains(this.lastRange.commonAncestorContainer)) {
        selection.removeAllRanges();
        selection.addRange(this.lastRange);
        return this.lastRange;
      }
      const range = document.createRange();
      range.selectNodeContents(this.active);
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
      return range;
    },

    insertHtml(html) {
      if (!this.active || !this.active.isConnected) {
        window.Toast.warn('先点一下要输入的位置');
        return;
      }
      // 优先使用当前真实光标位置，避免上一次缓存的位置把公式插到别的行
      this.saveSelection();
      this.active.focus();
      this.restoreSelection();
      const token = `slot${++this.slotCounter}`;
      let index = 0;
      const snippet = String(html).replace(/class="slot"/g, () => `class="slot" data-slot="${token}-${index++}"`);
      const isBlock = /<(p|div|ul|ol|li|table|h[1-6])\b/i.test(snippet);
      const selection = window.getSelection();
      if (isBlock) {
        // 块内容不要插进上下标或占位格里，否则可能继承格子的居中样式
        if (selection && selection.rangeCount) {
          const startNode = selection.getRangeAt(0).startContainer;
          const startEl = startNode.nodeType === 1 ? startNode : startNode.parentElement;
          const slot = startEl && startEl.closest('.slot, sub, sup');
          if (slot) {
            const after = document.createRange();
            after.setStartAfter(slot);
            after.collapse(true);
            selection.removeAllRanges();
            selection.addRange(after);
          }
        }
        document.execCommand('insertHTML', false, snippet);
      } else if (selection && selection.rangeCount) {
        // 行内公式（分数、根号、上下标等）用 Range 直接插入，
        // 避免 execCommand 在段落末尾把 inline-flex 拆到新段落
        let range = this.ensureInlineRange(selection.getRangeAt(0));
        range.deleteContents();
        const tpl = document.createElement('template');
        tpl.innerHTML = snippet;
        const nodes = Array.from(tpl.content.childNodes);
        range.insertNode(tpl.content);
        const last = nodes[nodes.length - 1];
        if (last) {
          const after = document.createRange();
          after.setStartAfter(last);
          after.collapse(true);
          selection.removeAllRanges();
          selection.addRange(after);
          this.lastRange = after.cloneRange();
        }
      }
      const first = this.active.querySelector(`[data-slot="${token}-0"]`);
      if (first) {
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(first);
        selection.removeAllRanges();
        selection.addRange(range);
        this.lastRange = range.cloneRange();
      }
      this.active.dispatchEvent(new Event('input', { bubbles: true }));
      this.normalizeEditorFormatting(this.active);
      const exitSlot = first && (first.dataset.exit === '1' ? first : first.closest('[data-exit="1"]'));
      if (exitSlot) this.armSlotExit(exitSlot);
    },

    cleanupStaleSlots(editor) {
      // 历史数据里可能出现占位格套占位格、格子内换行，导致公式被挤到下一行；
      // 这里把非结构性的旧占位格外层拆掉，并清除分数/上下标格内的换行
      if (!editor) return;
      const isStructural = (el) => !!(el && el.closest && el.closest('.num, .den, .m-cell, .top, .bottom, sub, sup'));
      editor.querySelectorAll('.num br, .den br, .m-cell br, .top br, .bottom br, sub br, sup br').forEach((br) => br.remove());
      const unwrap = (el) => {
        const parent = el.parentNode;
        if (!parent) return;
        while (el.firstChild) parent.insertBefore(el.firstChild, el);
        parent.removeChild(el);
      };
      Array.from(editor.querySelectorAll('.slot')).forEach((slot) => {
        if (!slot.isConnected || isStructural(slot)) return;
        const outer = slot.parentElement && slot.parentElement.closest('.slot');
        const hasBlock = !!slot.querySelector('div, p, li, table, ul, ol');
        const hasBr = !!slot.querySelector('br');
        if (!outer && !hasBlock && !hasBr) return;
        if (outer && !isStructural(outer)) {
          Array.from(outer.children).forEach((child) => { if (child.tagName === 'BR') child.remove(); });
          unwrap(outer);
          return;
        }
        if (!outer) {
          Array.from(slot.children).forEach((child) => { if (child.tagName === 'BR') child.remove(); });
          unwrap(slot);
        }
      });
      // 清掉历史遗留的完全空块（保留带 <br> 的空行和光标所在的块）
      const currentSelection = window.getSelection();
      const caretNode = currentSelection && currentSelection.rangeCount ? currentSelection.getRangeAt(0).startContainer : null;
      editor.querySelectorAll('div, p').forEach((block) => {
        if (block === editor || block.textContent.trim()) return;
        if (block.querySelector('img, .frac, .sqrt, .matrix, .slot, br, sub, sup')) return;
        if (caretNode && block.contains(caretNode)) return;
        block.remove();
      });
    },

    normalizeEditorFormatting(editor) {
      // 清除输入法/插入操作带进来的居中、缩进样式和行首空白
      if (!editor || !editor.isConnected) return;
      this.cleanupStaleSlots(editor);
      editor.style.removeProperty('text-align');
      const blocks = editor.querySelectorAll('p,div,li,blockquote,h1,h2,h3,h4,h5,h6');
      blocks.forEach((block) => {
        if (block.style) {
          block.style.removeProperty('text-align');
          block.style.removeProperty('text-indent');
          block.style.removeProperty('margin-left');
          if (!block.getAttribute('style')) block.removeAttribute('style');
        }
        if (block.hasAttribute('align')) block.removeAttribute('align');
        let node = block.firstChild;
        while (node && node.nodeType === 3) {
          const cleaned = node.data.replace(/^[\s\u00A0\u3000]+/, '');
          if (cleaned) {
            if (cleaned !== node.data) node.data = cleaned;
            break;
          }
          const next = node.nextSibling;
          node.remove();
          node = next;
        }
      });
    },

    handleSlotClick(event) {
      // 点击只有占位符 □ 的格子时自动选中它，直接打字即可替换，不用先删方框
      const slot = event.target.closest && event.target.closest('.slot');
      if (!slot) return;
      const editor = slot.closest('.rich-editor[contenteditable="true"]');
      if (!editor) return;
      if (slot.textContent.replace(/\u200B/g, '').trim() !== '□') return;
      const selection = window.getSelection();
      if (!selection) return;
      const range = document.createRange();
      range.selectNodeContents(slot);
      selection.removeAllRanges();
      selection.addRange(range);
      this.active = editor;
      this.lastRange = range.cloneRange();
    },

    ensureInlineRange(range) {
      // 光标落在编辑区根节点（段落之间）时，移到末尾段落内部，避免行内公式另起一段
      const editor = this.active;
      if (!editor) return range;
      const startEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
      if (!startEl) return range;
      let el = startEl;
      let inBlock = false;
      while (el && el !== editor) {
        if (/^(P|DIV|LI|BLOCKQUOTE|H[1-6])$/.test(el.tagName)) { inBlock = true; break; }
        el = el.parentElement;
      }
      if (inBlock || startEl !== editor) return range;
      const isBlock = (node) => node && node.nodeType === 1 && /^(P|DIV|LI|BLOCKQUOTE|H[1-6])$/.test(node.tagName);
      let block = null;
      const offset = Math.min(range.startOffset, editor.childNodes.length);
      for (let i = offset - 1; i >= 0; i--) {
        if (isBlock(editor.childNodes[i])) { block = editor.childNodes[i]; break; }
      }
      if (!block) {
        for (let i = offset; i < editor.childNodes.length; i++) {
          if (isBlock(editor.childNodes[i])) { block = editor.childNodes[i]; break; }
        }
      }
      if (!block) return range;
      let target = block;
      while (target.lastChild && isBlock(target.lastChild)) target = target.lastChild;
      const r = document.createRange();
      r.selectNodeContents(target);
      r.collapse(false);
      return r;
    },

    armSlotExit(slot) {
      const editor = this.active;
      if (!editor) return;
      const handler = (event) => {
        if (event.isComposing) return;
        const selection = window.getSelection();
        if (!selection || !selection.rangeCount) {
          editor.removeEventListener('input', handler);
          return;
        }
        const range = selection.getRangeAt(0);
        if (!slot.isConnected || !slot.contains(range.startContainer)) {
          editor.removeEventListener('input', handler);
          return;
        }
        editor.removeEventListener('input', handler);
        setTimeout(() => {
          if (!slot.isConnected) return;
          const target = slot.closest('sub,sup') || slot;
          const caret = document.createRange();
          caret.setStartAfter(target);
          caret.collapse(true);
          const current = window.getSelection();
          if (!current) return;
          current.removeAllRanges();
          current.addRange(caret);
          this.lastRange = caret.cloneRange();
        }, 0);
      };
      editor.addEventListener('input', handler);
    },

    handleBeforeInput(event) {
      const editor = event.target.closest && event.target.closest('.rich-editor[contenteditable="true"]');
      if (!editor) return;
      const selection = window.getSelection();
      if (!selection || !selection.rangeCount) return;
      const range = selection.getRangeAt(0);
      if (range.collapsed && event.data && event.inputType === 'insertText' && event.data !== '_' && event.data !== '^') {
        const formula = this.formulaAtCaretAfter(range, editor);
        if (formula) {
          // 光标在分数/根号等行内公式前面时，浏览器容易把输入内容塞进公式内部；
          // 这里直接把字符写到公式前面的文本节点，保证可以在公式前输入数字或文字
          event.preventDefault();
          const prev = formula.previousSibling;
          let text = prev;
          if (!text || text.nodeType !== 3) {
            text = document.createTextNode('');
            formula.parentNode.insertBefore(text, formula);
          }
          text.appendData(event.data);
          const caret = document.createRange();
          caret.setStart(text, text.length);
          caret.collapse(true);
          selection.removeAllRanges();
          selection.addRange(caret);
          this.lastRange = caret.cloneRange();
          this.active = editor;
          editor.dispatchEvent(new Event('input', { bubbles: true }));
          return;
        }
        const beforeFormula = this.formulaAtCaretBefore(range, editor);
        if (beforeFormula) {
          // 同理，光标在公式后面时，输入内容不能又被浏览器塞回分母
          event.preventDefault();
          const next = beforeFormula.nextSibling;
          let text = next;
          if (!text || text.nodeType !== 3) {
            text = document.createTextNode('');
            beforeFormula.parentNode.insertBefore(text, beforeFormula.nextSibling);
          }
          text.insertData(0, event.data);
          const caret = document.createRange();
          caret.setStart(text, event.data.length);
          caret.collapse(true);
          selection.removeAllRanges();
          selection.addRange(caret);
          this.lastRange = caret.cloneRange();
          this.active = editor;
          editor.dispatchEvent(new Event('input', { bubbles: true }));
          return;
        }
      }
      const data = event.data;
      if (!data || (data !== '_' && data !== '^')) return;
      if (event.inputType && event.inputType !== 'insertText') return;
      if (!editor.contains(range.commonAncestorContainer)) return;
      const startEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
      if (startEl && startEl.closest('sub,sup')) return;
      event.preventDefault();
      const tag = data === '_' ? 'sub' : 'sup';
      let exitWrapper = null;
      if (!range.collapsed) {
        const wrapper = document.createElement(tag);
        wrapper.appendChild(range.extractContents());
        range.insertNode(wrapper);
        const caret = document.createRange();
        caret.setStartAfter(wrapper);
        caret.collapse(true);
        selection.removeAllRanges();
        selection.addRange(caret);
      } else {
        const wrapper = document.createElement(tag);
        wrapper.appendChild(document.createTextNode('\u200B'));
        range.insertNode(wrapper);
        const caret = document.createRange();
        caret.setStart(wrapper.firstChild, 1);
        caret.collapse(true);
        selection.removeAllRanges();
        selection.addRange(caret);
        wrapper.dataset.exit = '1';
        exitWrapper = wrapper;
      }
      this.lastRange = selection.getRangeAt(0).cloneRange();
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      if (exitWrapper) this.armSlotExit(exitWrapper);
    },

    formulaAtCaretAfter(range, editor) {
      const isFormula = (node) => node && node.nodeType === 1 && node.matches && node.matches('.frac, .sqrt, .comb, .matrix');
      let node = null;
      if (range.startContainer.nodeType === 1) {
        node = range.startContainer.childNodes[range.startOffset] || null;
      } else {
        if (range.startOffset < range.startContainer.data.length) return null;
        node = range.startContainer.nextSibling;
      }
      while (node && node.nodeType === 3 && !node.data) node = node.nextSibling;
      if (node && node.nodeType === 1 && !isFormula(node)) {
        let first = node.firstChild;
        while (first && first.nodeType === 3 && !first.data) first = first.nextSibling;
        if (isFormula(first)) node = first;
      }
      if (!isFormula(node) || !editor.contains(node)) return null;
      return node;
    },

    formulaAtCaretBefore(range, editor) {
      const isFormula = (node) => node && node.nodeType === 1 && node.matches && node.matches('.frac, .sqrt, .comb, .matrix');
      let node = null;
      if (range.startContainer.nodeType === 1) {
        node = range.startContainer.childNodes[range.startOffset - 1] || null;
      } else {
        if (range.startOffset > 0) return null;
        node = range.startContainer.previousSibling;
      }
      while (node && node.nodeType === 3 && !node.data) node = node.previousSibling;
      if (node && node.nodeType === 1 && !isFormula(node)) {
        let last = node.lastChild;
        while (last && last.nodeType === 3 && !last.data) last = last.previousSibling;
        if (isFormula(last)) node = last;
      }
      if (!isFormula(node) || !editor.contains(node)) return null;
      return node;
    },

    exitScriptAfterSpace(editor) {
      // 输入法可能把空格直接写进下标（表现为 x<sub>1&nbsp;</sub>），
      // 此时按键事件不可靠，靠 input 事件把空格移出下标并退出
      const selection = window.getSelection();
      if (!selection || !selection.rangeCount) return;
      const range = selection.getRangeAt(0);
      if (!range.collapsed) return;
      const startEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
      const scriptEl = startEl && startEl.closest('sub,sup');
      if (!scriptEl || !editor.contains(scriptEl)) return;
      const probe = range.cloneRange();
      probe.selectNodeContents(scriptEl);
      probe.setEnd(range.startContainer, range.startOffset);
      if (!/[\s\u00A0]$/.test(probe.toString())) return;
      const node = range.startContainer;
      if (node.nodeType === 3 && range.startOffset > 0 && /[\s\u00A0]/.test(node.data.charAt(range.startOffset - 1))) {
        node.deleteData(range.startOffset - 1, 1);
      }
      this.detachFromScript(scriptEl, ' ');
    },

    cleanupEmptyScripts(editor) {
      if (!editor) return;
      editor.querySelectorAll('sub,sup').forEach((el) => {
        if (el.querySelector('img')) return;
        if (el.textContent.replace(/\u200B/g, '').trim()) return;
        if (el.dataset.exit === '1' && el.textContent.includes('\u200B')) return;
        const selection = window.getSelection();
        const caretInside = !!(selection && selection.rangeCount && el.contains(selection.getRangeAt(0).startContainer));
        const parent = el.parentNode;
        const next = el.nextSibling;
        el.remove();
        if (caretInside && selection) {
          const caret = document.createRange();
          if (next) caret.setStartBefore(next);
          else caret.selectNodeContents(parent);
          caret.collapse(true);
          selection.removeAllRanges();
          selection.addRange(caret);
          this.lastRange = caret.cloneRange();
        }
      });
    },

    handleScriptKeydown(event) {
      // 输入法组词期间的空格会被输入法用于上屏，交给 compositionend 处理；
      // 但组词结束后仍可能是 keyCode 229，不能因此忽略空格
      if (event.isComposing) return;
      const editor = event.target.closest && event.target.closest('.rich-editor[contenteditable="true"]');
      if (!editor) return;
      const selection = window.getSelection();
      if (!selection || !selection.rangeCount) return;
      const range = selection.getRangeAt(0);
      if (!range.collapsed) return;
      const startEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
      const scriptEl = startEl && startEl.closest('sub,sup');
      if (!scriptEl || !editor.contains(scriptEl)) return;
      const isSpace = event.key === ' ' || event.key === 'Spacebar' || event.code === 'Space';
      if (!isSpace && !['ArrowRight', 'ArrowLeft', 'Enter', 'Escape'].includes(event.key)) return;
      if (event.key === 'ArrowLeft') {
        // 在下标/上标开头按 ←：退出到下标/上标前面
        const before = range.cloneRange();
        before.selectNodeContents(scriptEl);
        before.setEnd(range.startContainer, range.startOffset);
        if (before.toString().replace(/[\s\u200B\u00A0]/g, '').length > 0) return;
        event.preventDefault();
        this.detachFromScriptBefore(scriptEl);
        return;
      }
      if (!isSpace) {
        const probe = range.cloneRange();
        probe.selectNodeContents(scriptEl);
        probe.setStart(range.endContainer, range.endOffset);
        if (probe.toString().replace(/\u200B/g, '').length > 0) return;
      }
      event.preventDefault();
      this.detachFromScript(scriptEl, isSpace ? ' ' : (event.key === 'Enter' ? 'br' : null));
    },

    handleSlotKeydown(event) {
      // 分数/根号/矩阵等公式：光标在公式最前面按 ← 移到公式前，在最后面按 → 移到公式后；
      // 空格只有在格子末尾才退出，否则允许在格子内正常输入空格（如 sin x）
      if (event.isComposing) return;
      const editor = event.target.closest && event.target.closest('.rich-editor[contenteditable="true"]');
      if (!editor) return;
      const selection = window.getSelection();
      if (!selection || !selection.rangeCount) return;
      const range = selection.getRangeAt(0);
      if (!range.collapsed) return;
      const startEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
      const slot = startEl && startEl.closest('.slot');
      if (slot && slot.closest('sub,sup')) return;
      const formula = startEl && startEl.closest('.frac, .sqrt, .comb, .matrix');
      const container = formula || slot;
      const isSpace = event.key === ' ' || event.key === 'Spacebar' || event.code === 'Space';
      const isRight = event.key === 'ArrowRight';
      const isLeft = event.key === 'ArrowLeft';
      const isEnter = event.key === 'Enter';
      if (!isSpace && !isRight && !isLeft && !isEnter) return;
      if (!container || !editor.contains(container)) {
        if (isLeft && range.startContainer.nodeType === 1) {
          const next = range.startContainer.childNodes[range.startOffset];
          const nextFormula = next && next.nodeType === 1
            ? (next.matches('.frac, .sqrt, .comb, .matrix') ? next : next.querySelector('.frac, .sqrt, .comb, .matrix'))
            : null;
          if (nextFormula) window.Toast.show('光标已经在公式前面，可以直接输入文字、数字或符号', 'ok', 1600);
        }
        return;
      }
      if (isEnter) {
        // 在占位格/公式里按回车时，先退出到公式后，再创建真正的换行，
        // 避免换行被清理逻辑移除或光标留在格子里
        event.preventDefault();
        const after = document.createRange();
        after.setStartAfter(container);
        after.collapse(true);
        selection.removeAllRanges();
        selection.addRange(after);
        this.lastRange = after.cloneRange();
        this.active = editor;
        document.execCommand('insertParagraph', false);
        const current = window.getSelection();
        const anchor = current && current.anchorNode;
        const anchorEl = anchor && (anchor.nodeType === 1 ? anchor : anchor.parentElement);
        if (!anchorEl || anchorEl.closest('.slot')) {
          const block = container.closest('p, div, li, blockquote, h1, h2, h3, h4, h5, h6');
          const newBlock = document.createElement('div');
          newBlock.innerHTML = '<br>';
          if (block && block !== editor && block.parentNode) block.parentNode.insertBefore(newBlock, block.nextSibling);
          else editor.appendChild(newBlock);
          const caret = document.createRange();
          caret.setStart(newBlock, 0);
          caret.collapse(true);
          if (current) {
            current.removeAllRanges();
            current.addRange(caret);
          }
          this.lastRange = caret.cloneRange();
          newBlock.scrollIntoView({ block: 'nearest' });
        } else if (anchorEl) {
          anchorEl.scrollIntoView({ block: 'nearest' });
        }
        this.cleanupStaleSlots(editor);
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
      if (isLeft) {
        const beforeProbe = document.createRange();
        beforeProbe.selectNodeContents(container);
        beforeProbe.setEnd(range.startContainer, range.startOffset);
        if (beforeProbe.toString().replace(/[\s\u200B\u00A0]/g, '').length > 0) return;
        event.preventDefault();
        const before = document.createRange();
        before.setStartBefore(container);
        before.collapse(true);
        selection.removeAllRanges();
        selection.addRange(before);
        this.lastRange = before.cloneRange();
        this.active = editor;
        this.flashFormula(container);
        window.Toast.show('光标已移到公式前，可以继续输入文字或数字', 'ok', 1400);
        return;
      }
      const probe = range.cloneRange();
      probe.selectNodeContents(container);
      probe.setStart(range.endContainer, range.endOffset);
      if (probe.toString().replace(/[\s\u200B\u00A0]/g, '').length > 0) return;
      if (isSpace) {
        if (!slot) return;
        // 只有还是空占位格时才用空格退出；已输入内容的格子让空格正常插入，
        // 否则无法输入 “sin x” 这类带空格的公式
        const slotText = slot.textContent.replace(/[\u200B\u00A0\s]/g, '');
        if (slotText && slotText !== '□') return;
      }
      event.preventDefault();
      const after = document.createRange();
      after.setStartAfter(container);
      after.collapse(true);
      if (isSpace) {
        const space = document.createTextNode('\u00A0');
        after.insertNode(space);
        const caret = document.createRange();
        caret.setStartAfter(space);
        caret.collapse(true);
        selection.removeAllRanges();
        selection.addRange(caret);
        this.lastRange = caret.cloneRange();
      } else {
        selection.removeAllRanges();
        selection.addRange(after);
        this.lastRange = after.cloneRange();
      }
      this.active = editor;
      this.flashFormula(container);
      if (isRight) window.Toast.show('光标已移到公式后，可以继续输入', 'ok', 1200);
      editor.dispatchEvent(new Event('input', { bubbles: true }));
    },

    flashFormula(container) {
      if (!container || !container.classList) return;
      container.classList.remove('formula-caret-flash');
      void container.offsetWidth;
      container.classList.add('formula-caret-flash');
      clearTimeout(container._caretFlashTimer);
      container._caretFlashTimer = setTimeout(() => container.classList.remove('formula-caret-flash'), 600);
    },

    handleScriptKeyup(event) {
      // 兜底：输入法吞掉 keydown 时，按键抬起仍尝试退出
      if (event.isComposing) return;
      if (!(event.key === ' ' || event.key === 'Spacebar' || event.code === 'Space')) return;
      const editor = event.target.closest && event.target.closest('.rich-editor[contenteditable="true"]');
      if (!editor) return;
      this.exitScriptAtCaret(editor, true);
    },

    handleCompositionEnd(event) {
      // 输入法上屏后（无论是否按空格触发），如果光标还在上下标里，自动退出
      const editor = event.target.closest && event.target.closest('.rich-editor[contenteditable="true"]');
      if (!editor) return;
      setTimeout(() => this.exitScriptAtCaret(editor, true), 0);
    },

    exitScriptAtCaret(editor, withSpace) {
      const selection = window.getSelection();
      if (!selection || !selection.rangeCount) return false;
      const range = selection.getRangeAt(0);
      if (!range.collapsed) return false;
      const startEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
      const scriptEl = startEl && startEl.closest('sub,sup');
      if (!scriptEl || !editor.contains(scriptEl)) return false;
      this.detachFromScript(scriptEl, withSpace ? ' ' : null);
      return true;
    },

    detachFromScriptBefore(scriptEl) {
      const editor = scriptEl.closest('.rich-editor[contenteditable="true"]');
      const parent = scriptEl.parentNode;
      if (!parent) return;
      scriptEl.classList.add('script-exit-flash');
      setTimeout(() => scriptEl.classList.remove('script-exit-flash'), 480);
      const range = document.createRange();
      range.setStartBefore(scriptEl);
      range.collapse(true);
      if (!scriptEl.textContent.replace(/\u200B/g, '').trim()) scriptEl.remove();
      const selection = window.getSelection();
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(range);
      }
      this.lastRange = range.cloneRange();
      if (editor) editor.dispatchEvent(new Event('input', { bubbles: true }));
      window.Toast.show(scriptEl.tagName === 'SUB' ? '光标已移出下标' : '光标已移出上标', 'ok', 1200);
    },

    detachFromScript(scriptEl, insert) {
      const editor = scriptEl.closest('.rich-editor[contenteditable="true"]');
      const parent = scriptEl.parentNode;
      if (!parent) return;
      scriptEl.classList.add('script-exit-flash');
      setTimeout(() => scriptEl.classList.remove('script-exit-flash'), 480);
      const next = scriptEl.nextSibling;
      const insertRange = document.createRange();
      if (next) insertRange.setStartBefore(next);
      else {
        insertRange.selectNodeContents(parent);
        insertRange.collapse(false);
      }
      if (!scriptEl.textContent.replace(/\u200B/g, '').trim()) scriptEl.remove();
      if (insert === ' ') {
        const space = document.createTextNode('\u00A0');
        insertRange.insertNode(space);
        insertRange.setStartAfter(space);
      } else if (insert === 'br') {
        const br = document.createElement('br');
        insertRange.insertNode(br);
        insertRange.setStartAfter(br);
      }
      insertRange.collapse(true);
      const selection = window.getSelection();
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(insertRange);
      }
      this.lastRange = insertRange.cloneRange();
      if (editor) editor.dispatchEvent(new Event('input', { bubbles: true }));
    },

    openPad() {
      const pad = document.getElementById('formula-pad');
      pad.classList.remove('hidden');
      this.padOpen = true;
      this.renderPadBody();
    },

    closePad() {
      document.getElementById('formula-pad').classList.add('hidden');
      this.padOpen = false;
    },

    togglePad() {
      if (this.padOpen) this.closePad();
      else this.openPad();
    },

    buildPad() {
      const body = document.getElementById('fp-body');
      body.innerHTML = '';
      this.renderPadBody();
    },

    renderPadBody() {
      const body = document.getElementById('fp-body');
      const groups = SNIPPETS[this.currentTab] || [];
      const flat = groups.flatMap((group) => group.items);
      body.innerHTML = groups.map((group) => `
        <div class="fp-group-title">${S().escapeHtml(group.title)}</div>
        <div class="fp-grid">
          ${group.items.map((item) => {
            const index = flat.indexOf(item);
            return `<button class="f-btn ${item.label.length > 3 ? 'wide' : ''}" data-group="${this.currentTab}" data-index="${index}" title="${S().escapeHtml(item.title || item.label)}">${item.label}</button>`;
          }).join('')}
        </div>`).join('');
      body.querySelectorAll('.f-btn').forEach((btn) => {
        btn.addEventListener('mousedown', (event) => event.preventDefault());
        btn.addEventListener('click', () => {
          const item = flat[Number(btn.dataset.index)];
          if (item) this.insertHtml(item.html);
        });
      });
    },

    bindPadDrag() {
      const pad = document.getElementById('formula-pad');
      const head = document.getElementById('fp-head');
      let dragging = false;
      let startX = 0;
      let startY = 0;
      let startLeft = 0;
      let startTop = 0;
      head.addEventListener('pointerdown', (event) => {
        if (event.target.closest('button')) return;
        const rect = pad.getBoundingClientRect();
        dragging = true;
        startX = event.clientX;
        startY = event.clientY;
        startLeft = rect.left;
        startTop = rect.top;
        pad.style.left = `${rect.left}px`;
        pad.style.top = `${rect.top}px`;
        pad.style.right = 'auto';
        pad.style.bottom = 'auto';
        head.setPointerCapture(event.pointerId);
      });
      head.addEventListener('pointermove', (event) => {
        if (!dragging) return;
        const width = pad.offsetWidth;
        const height = pad.offsetHeight;
        const left = Math.max(8, Math.min(startLeft + event.clientX - startX, window.innerWidth - width - 8));
        const top = Math.max(8, Math.min(startTop + event.clientY - startY, window.innerHeight - height - 8));
        pad.style.left = `${left}px`;
        pad.style.top = `${top}px`;
      });
      head.addEventListener('pointerup', () => { dragging = false; });
      head.addEventListener('pointercancel', () => { dragging = false; });
    },

    applyColor(color) {
      if (!this.active || !this.active.isConnected) {
        window.Toast.warn('先点一下要变色的文字');
        return;
      }
      const selection = window.getSelection();
      if (!selection || !selection.rangeCount || selection.isCollapsed) {
        window.Toast.warn('请先选中要变色的文字');
        return;
      }
      const range = selection.getRangeAt(0);
      if (!this.active.contains(range.commonAncestorContainer)) {
        window.Toast.warn('请选中当前输入框里的文字');
        return;
      }
      document.execCommand('foreColor', false, color);
      this.active.dispatchEvent(new Event('input', { bubbles: true }));
    },

    openColor(anchor) {
      this.saveSelection();
      window.ColorPalette.open(anchor, (color) => this.applyColor(color));
    },

    async insertImage(options = {}) {
      this.saveSelection();
      const filePath = await window.api.pickImage();
      if (!filePath) return;
      this.openImageOrientation(filePath, options);
    },

    openImageOrientation(filePath, options) {
      let rotation = 0;
      window.Modal.open({
        title: '确认图片方向',
        size: 'lg',
        body: `<div class="image-orient"><canvas id="orient-canvas"></canvas></div>
          <p class="panel-hint" style="margin:10px 0 0">照片如果横着，先旋转到文字朝上，再点“开始识别”。横拍手写答案建议先旋转。</p>`,
        footer: `
          <div class="spacer"></div>
          <button class="btn btn-ghost" data-cancel>取消</button>
          <button class="btn btn-sm" data-rotate="-90">↺ 向左转</button>
          <button class="btn btn-sm" data-rotate="90">↻ 向右转</button>
          <button class="btn btn-primary" data-start>开始识别</button>`,
        onMount(mask, { close }) {
          const canvas = mask.querySelector('#orient-canvas');
          const image = new Image();
          const draw = () => {
            if (!canvas || !image.naturalWidth) return;
            const maxWidth = Math.min(620, window.innerWidth * 0.55);
            const maxHeight = 360;
            const rotated = rotation % 180 !== 0;
            const logicalWidth = rotated ? image.naturalHeight : image.naturalWidth;
            const logicalHeight = rotated ? image.naturalWidth : image.naturalHeight;
            const scale = Math.min(maxWidth / logicalWidth, maxHeight / logicalHeight, 1);
            canvas.width = Math.max(1, Math.round(logicalWidth * scale));
            canvas.height = Math.max(1, Math.round(logicalHeight * scale));
            const ctx = canvas.getContext('2d');
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.save();
            ctx.translate(canvas.width / 2, canvas.height / 2);
            ctx.rotate((rotation * Math.PI) / 180);
            ctx.drawImage(
              image,
              -image.naturalWidth * scale / 2,
              -image.naturalHeight * scale / 2,
              image.naturalWidth * scale,
              image.naturalHeight * scale
            );
            ctx.restore();
          };
          image.onload = draw;
          image.onerror = () => {
            if (canvas) canvas.parentElement.innerHTML = '<p class="muted">图片预览失败，但仍可直接开始识别。</p>';
          };
          image.src = window.api.fileUrl(filePath);
          mask.querySelectorAll('[data-rotate]').forEach((btn) => {
            btn.addEventListener('click', () => {
              rotation = (rotation + Number(btn.dataset.rotate) + 360) % 360;
              draw();
            });
          });
          mask.querySelector('[data-cancel]')?.addEventListener('click', close);
          mask.querySelector('[data-start]')?.addEventListener('click', () => {
            close();
            RichEditor.recognizeImage(filePath, options, rotation);
          });
        }
      });
    },

    async recognizeImage(filePath, options, rotation) {
      const loading = window.Modal.open({
        title: '正在识别图片',
        size: 'sm',
        closeOnMask: false,
        body: `<div class="ai-loading">
          <div class="ai-spinner"></div>
          <h3>本地 AI 正在识别</h3>
          <p>首次使用需要加载 Qwen2.5-VL 模型，可能需要 1–2 分钟；请不要关闭窗口。</p>
          <p class="ai-elapsed" id="ai-elapsed">已等待 0 秒</p>
        </div>`
      });
      const started = Date.now();
      const timer = setInterval(() => {
        const elapsed = document.getElementById('ai-elapsed');
        if (elapsed) elapsed.textContent = `已等待 ${Math.floor((Date.now() - started) / 1000)} 秒`;
      }, 1000);
      let result;
      try {
        result = await window.api.ocrImage({
          filePath,
          copy: options.copy !== false,
          prefix: options.prefix || 'img',
          rotation: rotation || 0
        });
      } finally {
        clearInterval(timer);
      }
      if (!result || !result.ok) {
        if (loading) loading.close();
        window.Toast.err((result && result.error) || '图片处理失败');
        return;
      }
      if (loading) loading.close();
      const preview = result.url || window.api.fileUrl(filePath);
      let noteText;
      let noteColor = 'var(--ink-faint)';
      if (result.engine === 'local-ai') {
        noteText = `本地 AI（${result.model || 'Qwen2.5-VL'}）已识别。x^2 会显示为上标，x_1 / x_{n+1} 会显示为下标；请检查后插入。`;
      } else if (result.aiError) {
        noteText = `本地 AI 不可用：${result.aiError}。已回退 Windows 离线 OCR；手写内容请手动修正。`;
        noteColor = 'var(--danger)';
      } else if (result.ocrOk) {
        noteText = 'Windows 离线 OCR 已完成。公式与符号可能识别不准，请在上方修正。';
      } else {
        noteText = `OCR 未成功：${result.ocrError || '未知错误'}。可以手动输入或仅插入图片。`;
        noteColor = 'var(--danger)';
      }
      const modal = window.Modal.open({
        title: '图片识别结果',
        size: 'lg',
        body: `
          <div class="oc-preview">
            <div><img src="${preview}" alt="待识别图片"></div>
            <div style="display:flex;flex-direction:column;gap:8px">
              <div class="field"><label>识别文字（可直接修改，确认后插入光标处）</label>
                <textarea class="textarea oc-text" id="ocr-text">${S().escapeHtml(result.text || '')}</textarea>
              </div>
              <div style="font-size:10.5px;color:${noteColor};line-height:1.6">
                ${S().escapeHtml(noteText)}
              </div>
            </div>
          </div>`,
        footer: `
          <div class="spacer"></div>
          <button class="btn btn-ghost" data-cancel>取消</button>
          ${options.copy !== false && result.url ? '<button class="btn" data-image>仅插入图片</button>' : ''}
          <button class="btn btn-primary" data-text>插入文字</button>`,
        onMount(mask, { close }) {
          mask.querySelector('[data-cancel]').addEventListener('click', close);
          const textBtn = mask.querySelector('[data-text]');
          const imgBtn = mask.querySelector('[data-image]');
          if (textBtn) {
            textBtn.addEventListener('click', () => {
              const value = mask.querySelector('#ocr-text').value.trim();
              if (!value) {
                window.Toast.warn('识别文字为空，可以先手动输入');
                return;
              }
              RichEditor.insertHtml(result.engine === 'local-ai' ? RichEditor.mathTextToHtml(value) : RichEditor.textToHtml(value));
              close();
            });
          }
          if (imgBtn) {
            imgBtn.addEventListener('click', () => {
              RichEditor.insertHtml(`<img src="${result.url}" alt="题目图片">`);
              close();
            });
          }
        }
      });
      return modal;
    },

    openHandwriting() {
      if (!this.active || !this.active.isConnected) {
        window.Toast.warn('先点一下要插入的位置');
        return;
      }
      this.saveSelection();
      const modal = window.Modal.open({
        title: '手写识别',
        size: 'lg',
        body: `<div class="handwriting-modal">
          <div class="hw-toolbar">
            <button class="btn btn-xs active" data-hw-mode="pen">${S().Icons.pen} 笔</button>
            <button class="btn btn-xs" data-hw-mode="eraser">橡皮</button>
            <button class="btn btn-xs" data-hw-undo>撤销</button>
            <button class="btn btn-xs" data-hw-clear>清空</button>
            <span style="flex:1"></span>
            <span class="hw-hint">可用鼠标、触控笔或手指书写</span>
          </div>
          <canvas id="hw-canvas" width="1000" height="560"></canvas>
          <div id="hw-result" class="hidden">
            <div class="field">
              <label>识别结果（可直接修改）</label>
              <textarea class="textarea" id="hw-text" placeholder="识别结果会出现在这里"></textarea>
            </div>
            <p class="panel-hint" style="margin:4px 0 0">识别结果里的 x^2 会显示为上标，x_1 或 x_{n+1} 会显示为下标。</p>
            <div class="hw-result-actions">
              <button class="btn btn-sm" data-hw-back>继续手写</button>
              <button class="btn btn-sm btn-primary" data-hw-insert>插入到光标</button>
            </div>
          </div>
          <div id="hw-status" class="hw-status hidden"></div>
        </div>`,
        footer: `
          <div class="spacer"></div>
          <button class="btn btn-ghost" data-hw-cancel>取消</button>
          <button class="btn btn-primary" data-hw-recognize>识别手写</button>`,
        onMount(mask, { close }) {
          const canvas = mask.querySelector('#hw-canvas');
          const ctx = canvas.getContext('2d');
          const toolbar = mask.querySelector('.hw-toolbar');
          const resultBox = mask.querySelector('#hw-result');
          const textarea = mask.querySelector('#hw-text');
          const status = mask.querySelector('#hw-status');
          const recognizeButton = mask.querySelector('[data-hw-recognize]');
          const strokes = [];
          let current = null;
          let mode = 'pen';

          const paintWhite = () => {
            ctx.save();
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.restore();
          };
          const drawStroke = (stroke) => {
            if (!stroke.points.length) return;
            ctx.save();
            ctx.strokeStyle = stroke.erase ? '#ffffff' : '#111111';
            ctx.lineWidth = stroke.width;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
            stroke.points.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
            if (stroke.points.length === 1) ctx.lineTo(stroke.points[0].x + 0.1, stroke.points[0].y + 0.1);
            ctx.stroke();
            ctx.restore();
          };
          const redraw = () => {
            paintWhite();
            strokes.forEach(drawStroke);
          };
          paintWhite();

          const position = (event) => {
            const rect = canvas.getBoundingClientRect();
            return {
              x: (event.clientX - rect.left) * canvas.width / rect.width,
              y: (event.clientY - rect.top) * canvas.height / rect.height
            };
          };
          canvas.addEventListener('pointerdown', (event) => {
            event.preventDefault();
            try { canvas.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
            const point = position(event);
            const pressure = event.pointerType === 'pen' ? (event.pressure || 0.5) : 0.5;
            current = {
              points: [point],
              width: mode === 'eraser' ? 30 : 2.6 + pressure * 3.4,
              erase: mode === 'eraser'
            };
            strokes.push(current);
            drawStroke(current);
          });
          canvas.addEventListener('pointermove', (event) => {
            if (!current) return;
            event.preventDefault();
            const point = position(event);
            const last = current.points[current.points.length - 1];
            if (Math.hypot(point.x - last.x, point.y - last.y) < 1) return;
            current.points.push(point);
            ctx.save();
            ctx.strokeStyle = current.erase ? '#ffffff' : '#111111';
            ctx.lineWidth = current.width;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(last.x, last.y);
            ctx.lineTo(point.x, point.y);
            ctx.stroke();
            ctx.restore();
          });
          const stop = () => { current = null; };
          canvas.addEventListener('pointerup', stop);
          canvas.addEventListener('pointercancel', stop);

          mask.querySelectorAll('[data-hw-mode]').forEach((btn) => {
            btn.addEventListener('click', () => {
              mode = btn.dataset.hwMode;
              mask.querySelectorAll('[data-hw-mode]').forEach((item) => item.classList.toggle('active', item === btn));
            });
          });
          mask.querySelector('[data-hw-undo]')?.addEventListener('click', () => {
            if (!strokes.length) return;
            strokes.pop();
            redraw();
          });
          mask.querySelector('[data-hw-clear]')?.addEventListener('click', () => {
            strokes.length = 0;
            redraw();
            resultBox.classList.add('hidden');
            status.classList.add('hidden');
          });
          const hasInk = () => {
            const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
            for (let i = 0; i < data.length; i += 4) {
              if (data[i] < 210 || data[i + 1] < 210 || data[i + 2] < 210) return true;
            }
            return false;
          };
          const recognize = async () => {
            if (!hasInk()) {
              window.Toast.warn('先在画布上写一点内容');
              return;
            }
            if (recognizeButton) recognizeButton.disabled = true;
            status.classList.remove('hidden');
            status.innerHTML = `<div class="ai-loading" style="padding:6px 0"><div class="ai-spinner"></div><h3>正在识别手写</h3><p>首次使用需要加载本地模型，可能需要 1–2 分钟。</p><p class="ai-elapsed" id="hw-elapsed">已等待 0 秒</p></div>`;
            const started = Date.now();
            const timer = setInterval(() => {
              const elapsed = mask.querySelector('#hw-elapsed');
              if (elapsed) elapsed.textContent = `已等待 ${Math.floor((Date.now() - started) / 1000)} 秒`;
            }, 1000);
            try {
              const dataUrl = canvas.toDataURL('image/png');
              const result = await window.api.recognizeHandwriting({ dataUrl });
              if (!result || !result.ok) {
                status.innerHTML = `<p class="danger">识别失败：${S().escapeHtml((result && result.error) || '未知错误')}</p>`;
                return;
              }
              status.classList.add('hidden');
              resultBox.classList.remove('hidden');
              canvas.classList.add('hidden');
              if (toolbar) toolbar.classList.add('hidden');
              if (recognizeButton) recognizeButton.classList.add('hidden');
              textarea.value = result.text || '';
              if (!result.text) window.Toast.warn('没有识别到内容，请写大一点或重写');
              setTimeout(() => textarea.focus(), 80);
            } catch (err) {
              status.innerHTML = `<p class="danger">识别失败：${S().escapeHtml(err.message)}</p>`;
            } finally {
              clearInterval(timer);
              if (recognizeButton) recognizeButton.disabled = false;
            }
          };
          recognizeButton?.addEventListener('click', recognize);
          mask.querySelector('[data-hw-back]')?.addEventListener('click', () => {
            resultBox.classList.add('hidden');
            status.classList.add('hidden');
            canvas.classList.remove('hidden');
            if (toolbar) toolbar.classList.remove('hidden');
            if (recognizeButton) recognizeButton.classList.remove('hidden');
          });
          mask.querySelector('[data-hw-insert]')?.addEventListener('click', () => {
            const value = textarea.value.trim();
            if (!value) {
              window.Toast.warn('识别结果为空，请先手写或手动输入');
              return;
            }
            RichEditor.insertHtml(RichEditor.mathTextToHtml(value));
            close();
          });
          mask.querySelector('[data-hw-cancel]')?.addEventListener('click', close);
        }
      });
      return modal;
    },

    textToHtml(text) {
      const lines = String(text || '').replace(/\r/g, '').split(/\n/);
      return lines.map((line) => `<p>${S().escapeHtml(line) || '<br>'}</p>`).join('');
    },

    mathTextToHtml(text) {
      const lines = String(text || '').replace(/\r/g, '').split(/\n/);
      return lines.map((line) => {
        let html = S().escapeHtml(String(line).replace(/&/g, ' '));
        html = this.latexToUnicode(html);
        html = html.replace(/(^|[^A-Za-z])lim\s*([A-Za-z])\s*→\s*([+\-]?(?:∞|[0-9]+|[A-Za-z]\d*))/g, '$1lim<sub>$2→$3</sub>');
        html = html
          .replace(/\^\(([^()]+)\)/g, '<sup>$1</sup>')
          .replace(/_\(([^()]+)\)/g, '<sub>$1</sub>')
          .replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>')
          .replace(/_\{([^{}]+)\}/g, '<sub>$1</sub>')
          .replace(/\^([A-Za-z0-9α-ωΑ-Ω]+)/g, '<sup>$1</sup>')
          .replace(/_([A-Za-z0-9α-ωΑ-Ω]+)/g, '<sub>$1</sub>')
          .replace(/(?<![A-Za-z])([A-Za-z])(\d+)/g, '$1<sub>$2</sub>');
        html = this.latexFracToHtml(html);
        html = html.replace(/\\[A-Za-z]+/g, '').replace(/\\[()[\]]/g, '').replace(/\$/g, '').replace(/\{\}/g, '');
        return `<p>${html || '<br>'}</p>`;
      }).join('');
    },

    latexToUnicode(text) {
      let out = String(text || '');
      out = out.replace(/\\[()[\]]/g, '');
      out = out.replace(/\\left\s*\\?([{}()[\]|.])/g, '$1').replace(/\\right\s*\\?([{}()[\]|.])/g, '$1');
      out = out.replace(/\\[{}]/g, (match) => (match === '\\{' ? '{' : '}'));
      out = out.replace(/\\begin\{cases\}/g, '{').replace(/\\end\{cases\}/g, '}');
      out = out.replace(/\\begin\{[^{}]*\}(\{[^{}]*\})?/g, '').replace(/\\end\{[^{}]*\}/g, '');
      out = out.replace(/&(?!(?:amp|lt|gt|quot|#\d+);)/g, ' ');
      out = out.replace(/\\\\/g, '<br>').replace(/\\ /g, ' ');
      out = out.replace(/\\mathbb\s*\{\s*([A-Za-z])\s*\}/g, (match, ch) => ({ R: 'ℝ', N: 'ℕ', Q: 'ℚ', Z: 'ℤ', C: 'ℂ' }[ch] || ch));
      out = out.replace(/\\(?:text|mathrm)\s*\{([^{}]*)\}/g, '$1');
      out = out.replace(/\\sqrt\s*\{([^{}]*)\}/g, '<span class="sqrt">$1</span>');
      out = out.replace(/\\[,;:!]/g, ' ');
      const symbols = {
        forall: '∀', exists: '∃', nexists: '∄', in: '∈', notin: '∉',
        subset: '⊂', subseteq: '⊆', cup: '∪', cap: '∩', emptyset: '∅', varnothing: '∅',
        leq: '≤', le: '≤', leqslant: '≤', geq: '≥', ge: '≥', geqslant: '≥',
        neq: '≠', ne: '≠', approx: '≈', equiv: '≡',
        to: '→', rightarrow: '→', Rightarrow: '⇒', Leftrightarrow: '⇔',
        cdot: '·', times: '×', div: '÷', pm: '±', mp: '∓', infty: '∞',
        alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε',
        zeta: 'ζ', eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ',
        nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', varphi: 'φ',
        chi: 'χ', psi: 'ψ', omega: 'ω',
        int: '∫', iint: '∬', iiint: '∭', oint: '∮', sum: '∑', prod: '∏',
        Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ',
        Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
        sin: 'sin', cos: 'cos', tan: 'tan', cot: 'cot', sec: 'sec', csc: 'csc',
        arcsin: 'arcsin', arccos: 'arccos', arctan: 'arctan',
        ln: 'ln', log: 'log', lg: 'lg', exp: 'exp', max: 'max', min: 'min',
        sup: 'sup', inf: 'inf', det: 'det', lim: 'lim', mod: 'mod',
        left: '', right: '', quad: ' ', qquad: '  '
      };
      out = out.replace(/\\([A-Za-z]+)/g, (match, name) => {
        if (name === 'frac') return match;
        if (Object.prototype.hasOwnProperty.call(symbols, name)) return symbols[name];
        return '';
      });
      return out;
    },

    latexFracToHtml(text) {
      let out = '';
      let i = 0;
      while (i < text.length) {
        const idx = text.indexOf('\\frac', i);
        if (idx < 0) {
          out += text.slice(i);
          break;
        }
        out += text.slice(i, idx);
        let j = idx + 5;
        while (text[j] === ' ') j++;
        const num = this.readBraceGroup(text, j);
        if (!num) {
          out += '\\frac';
          i = idx + 5;
          continue;
        }
        let k = num.end;
        while (text[k] === ' ') k++;
        const den = this.readBraceGroup(text, k);
        if (!den) {
          out += text.slice(idx, num.end);
          i = num.end;
          continue;
        }
        out += `<span class="frac"><span class="num">${this.latexFracToHtml(num.content)}</span><span class="den">${this.latexFracToHtml(den.content)}</span></span>`;
        i = den.end;
      }
      return out;
    },

    readBraceGroup(text, start) {
      if (text[start] !== '{') return null;
      let depth = 0;
      for (let i = start; i < text.length; i++) {
        if (text[i] === '{') depth++;
        else if (text[i] === '}') {
          depth--;
          if (depth === 0) return { content: text.slice(start + 1, i), end: i + 1 };
        }
      }
      return null;
    },

    handlePaste(event) {
      const editor = event.target.closest && event.target.closest('.rich-editor[contenteditable="true"]');
      if (!editor) return;
      const clipboard = event.clipboardData;
      const imageItem = clipboard && Array.from(clipboard.items || []).find((item) => item.type && item.type.startsWith('image/'));
      if (imageItem) {
        const file = imageItem.getAsFile();
        if (file) {
          event.preventDefault();
          this.active = editor;
          this.saveSelection();
          this.handlePastedImage(file, { copy: true, prefix: 'paste' });
          return;
        }
      }
      const text = clipboard && clipboard.getData('text/plain');
      if (!text) return;
      event.preventDefault();
      document.execCommand('insertText', false, text);
    },

    handlePastedImage(file, options = {}) {
      const reader = new FileReader();
      reader.onload = async () => {
        const dataUrl = String(reader.result || '');
        if (!/^data:image\//i.test(dataUrl)) return;
        const result = await window.api.savePastedImage({ dataUrl });
        if (!result || !result.ok || !result.filePath) {
          window.Toast.err((result && result.error) || '粘贴图片失败');
          return;
        }
        this.openImageOrientation(result.filePath, options);
      };
      reader.onerror = () => window.Toast.err('读取剪贴板图片失败');
      reader.readAsDataURL(file);
    },

    renderJumps(html, bookId) {
      const tpl = document.createElement('template');
      tpl.innerHTML = S().sanitizeHtml(html || '');
      const walker = document.createTreeWalker(tpl.content, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          if (!node.nodeValue || node.nodeValue.indexOf('[[') === -1) return NodeFilter.FILTER_REJECT;
          if (node.parentElement && node.parentElement.closest('.jump-chip')) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach((node) => this.convertJumps(node, bookId));
      return tpl.innerHTML;
    },

    convertJumps(textNode, bookId) {
      const text = textNode.nodeValue;
      const regex = /\\?\[\[\s*(?:([MQ])\s*\.\s*(\d+)|(\d{2,4})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*(?:--|—|–)\s*(\d+))\s*\\?\]\]/g;
      let match;
      let last = 0;
      const frag = document.createDocumentFragment();
      let changed = false;
      while ((match = regex.exec(text))) {
        changed = true;
        if (match.index > last) frag.appendChild(document.createTextNode(text.slice(last, match.index)));
        let chip;
        if (match[1]) {
          const letter = match[1];
          const num = Number(match[2]);
          const target = this.resolveJump(letter, num, bookId);
          chip = document.createElement('span');
          chip.className = `jump-chip${target ? '' : ' missing'}`;
          chip.dataset.jump = letter;
          chip.dataset.num = String(num);
          chip.dataset.book = bookId || S().activeBook;
          chip.textContent = `${letter}.${num}`;
          chip.title = target
            ? (letter === 'M' ? '查看 MEA 条目' : '跳转到该题')
            : '未找到对应条目';
        } else {
          const yearText = match[3];
          const month = Number(match[4]);
          const day = Number(match[5]);
          const seq = Number(match[6]);
          const year = yearText.length === 2 ? `20${yearText}` : yearText;
          const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          const target = S().findQuestionByDateSeq(date, seq, bookId || S().activeBook);
          chip = document.createElement('span');
          chip.className = `jump-chip${target ? '' : ' missing'}`;
          chip.dataset.jump = 'D';
          chip.dataset.date = date;
          chip.dataset.seq = String(seq);
          chip.dataset.book = bookId || S().activeBook;
          chip.textContent = `${yearText}.${month}.${day} 第${seq}题`;
          chip.title = target
            ? `跳转到 ${date} 第 ${seq} 题`
            : `未找到 ${date} 第 ${seq} 题`;
        }
        frag.appendChild(chip);
        last = regex.lastIndex;
      }
      if (!changed) return;
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      textNode.parentNode.replaceChild(frag, textNode);
    },

    resolveJump(letter, num, bookId) {
      if (letter === 'M') return S().findMeaByNumber(num, bookId || S().activeBook);
      if (letter === 'Q') return S().findQuestionByNumber(num, bookId || S().activeBook);
      return null;
    },

    handleJumpClick(event) {
      const chip = event.target.closest && event.target.closest('.jump-chip');
      if (!chip) return;
      event.preventDefault();
      event.stopPropagation();
      const letter = chip.dataset.jump;
      const num = Number(chip.dataset.num);
      const bookId = chip.dataset.book || S().activeBook;
      if (letter === 'M') {
        if (window.Pages && window.Pages.showMeaByNumber) window.Pages.showMeaByNumber(chip, num, bookId);
      } else if (letter === 'Q') {
        if (window.Pages && window.Pages.openQuestionByNumber) window.Pages.openQuestionByNumber(num, bookId);
      } else if (letter === 'D') {
        if (window.Pages && window.Pages.openQuestionByDateSeq) {
          window.Pages.openQuestionByDateSeq(chip.dataset.date, Number(chip.dataset.seq), bookId);
        }
      }
    },

    splitLines(html) {
      const root = document.createElement('div');
      root.innerHTML = S().sanitizeHtml(html || '');
      const blockTags = new Set(['P', 'DIV', 'LI', 'UL', 'OL', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE']);
      const lines = [];
      let buffer = [];
      const flush = () => {
        if (!buffer.length) return;
        const wrap = document.createElement('div');
        buffer.forEach((node) => wrap.appendChild(node.cloneNode(true)));
        const inner = wrap.innerHTML;
        if (S().stripHtml(inner) || /<img\b/i.test(inner)) {
          lines.push({ html: `<p>${inner}</p>`, text: S().stripHtml(inner) });
        }
        buffer = [];
      };
      const hasBlockChild = (element) => Array.from(element.children).some((child) => blockTags.has(child.tagName));
      const processNode = (node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          buffer.push(node.cloneNode(true));
          return;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        if (node.tagName === 'BR') {
          flush();
          return;
        }
        if (!blockTags.has(node.tagName)) {
          buffer.push(node.cloneNode(true));
          return;
        }
        flush();
        if (hasBlockChild(node)) {
          Array.from(node.childNodes).forEach(processNode);
          flush();
          return;
        }
        const inner = node.innerHTML;
        if (/<br\b/i.test(inner)) {
          inner.split(/<br\s*\/?>/i).forEach((part) => {
            if (!S().stripHtml(part) && !/<img\b/i.test(part)) return;
            lines.push({ html: `<p>${part}</p>`, text: S().stripHtml(part) });
          });
        } else if (S().stripHtml(inner) || /<img\b/i.test(inner)) {
          lines.push({ html: node.outerHTML, text: S().stripHtml(inner) });
        }
      };
      Array.from(root.childNodes).forEach(processNode);
      flush();
      if (!lines.length) lines.push({ html: '<p><br></p>', text: '' });
      return lines;
    }
  };

  window.RichEditor = RichEditor;
})();
