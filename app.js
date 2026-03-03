/* =====================================================
   MILK TRACKER — app.js
   Auth: Firebase Google Sign-In
   DB:   Firestore  users/{uid}/months/{YYYY-MM}
   ===================================================== */

const MONTHS_HI = ['जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून',
    'जुलाई', 'अगस्त', 'सितम्बर', 'अक्टूबर', 'नवम्बर', 'दिसम्बर'];
const DAYS_IN_MONTH = (y, m) => new Date(y, m + 1, 0).getDate();

// ── DOM refs (may be null until appWrapper shown) ─────────────────────────
const monthSel = () => document.getElementById('monthSelect');
const yearSel = () => document.getElementById('yearSelect');
const priceEl = () => document.getElementById('pricePerKg');
const dayInp = () => document.getElementById('dayInput');
const milkInp = () => document.getElementById('milkInput');
const tableBody = () => document.getElementById('tableBody');
const errorMsgEl = () => document.getElementById('errorMsg');

// ── Local cache for current month ─────────────────────────────────────────
let currentUser = null;
let currentData = {};   // { day: kg, ... }
let currentPrice = 0;

// ==========================================================================
//  AUTH
// ==========================================================================

auth.onAuthStateChanged(user => {
    if (user) {
        currentUser = user;
        showApp();
    } else {
        currentUser = null;
        showLoginScreen();
    }
});

function showLoginScreen() {
    document.getElementById('loginOverlay').style.display = 'flex';
    document.getElementById('appWrapper').style.display = 'none';
}

function showApp() {
    document.getElementById('loginOverlay').style.display = 'none';
    document.getElementById('appWrapper').style.display = 'block';

    // Show user profile
    const photo = document.getElementById('userPhoto');
    const name = document.getElementById('userName');
    if (currentUser.photoURL) photo.src = currentUser.photoURL;
    else photo.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(currentUser.displayName || 'User')}&background=4a9eff&color=fff`;
    name.textContent = currentUser.displayName?.split(' ')[0] || 'User';

    initApp();
}

function signInWithGoogle() {
    const btn = document.getElementById('googleLoginBtn');
    btn.disabled = true;
    btn.innerHTML = `<span class="spin-icon">⏳</span> Login हो रहा है...`;

    auth.signInWithPopup(provider)
        .catch(err => {
            btn.disabled = false;
            btn.innerHTML = `<svg width="20" height="20" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.18 1.48-4.97 2.31-8.16 2.31-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg> Google se Login karo`;
            showToast('⚠️ Login fail: ' + (err.message || 'Please try again'));
        });
}

function signOutUser() {
    if (!confirm('Kya aap logout karna chahte hain?')) return;
    auth.signOut();
    showToast('👋 Logout ho gaye!');
}

// ==========================================================================
//  APP INIT
// ==========================================================================

function initApp() {
    populateYears();
    const now = new Date();
    monthSel().value = now.getMonth();
    yearSel().value = now.getFullYear();

    monthSel().addEventListener('change', loadMonthData);
    yearSel().addEventListener('change', loadMonthData);
    priceEl().addEventListener('input', onPriceChange);

    dayInp().addEventListener('keydown', e => e.key === 'Enter' && addEntry());
    milkInp().addEventListener('keydown', e => e.key === 'Enter' && addEntry());

    loadMonthData();
}

function populateYears() {
    const ys = yearSel();
    ys.innerHTML = '';
    const cur = new Date().getFullYear();
    for (let y = cur - 3; y <= cur + 1; y++) {
        const opt = document.createElement('option');
        opt.value = y; opt.textContent = y;
        if (y === cur) opt.selected = true;
        ys.appendChild(opt);
    }
}

// ==========================================================================
//  FIRESTORE HELPERS
// ==========================================================================

function monthDocRef() {
    const y = yearSel().value;
    const m = String(+monthSel().value + 1).padStart(2, '0');
    return db.collection('users').doc(currentUser.uid)
        .collection('months').doc(`${y}-${m}`);
}

async function loadMonthData() {
    showLoading(true);
    currentData = {};
    currentPrice = 0;
    try {
        const snap = await monthDocRef().get();
        if (snap.exists) {
            const d = snap.data();
            currentData = d.days || {};
            currentPrice = d.price || 0;
        }
        if (priceEl()) priceEl().value = currentPrice || '';
    } catch (e) {
        showToast('⚠️ Data load नहीं हुआ: ' + e.message);
    }
    showLoading(false);
    render();
}

async function persistMonth() {
    if (!currentUser) return;
    try {
        await monthDocRef().set({
            days: currentData,
            price: currentPrice,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });
    } catch (e) {
        showToast('⚠️ Save नहीं हुआ: ' + e.message);
    }
}

// ==========================================================================
//  PRICE
// ==========================================================================

function onPriceChange() {
    currentPrice = parseFloat(priceEl().value) || 0;
    persistMonth();
    updateStats();
}

// ==========================================================================
//  ADD / DELETE / CLEAR
// ==========================================================================

async function addEntry() {
    clearError();
    const day = parseInt(dayInp().value);
    const milk = parseFloat(milkInp().value);
    const yr = parseInt(yearSel().value);
    const mo = parseInt(monthSel().value);
    const max = DAYS_IN_MONTH(yr, mo);

    if (!dayInp().value || isNaN(day)) return showError('⚠️ दिन डालें (1–' + max + ')');
    if (day < 1 || day > max) return showError(`⚠️ इस महीने में सिर्फ ${max} दिन हैं`);
    if (!milkInp().value || isNaN(milk) || milk < 0) return showError('⚠️ दूध की सही मात्रा डालें (kg में)');

    currentData[day] = milk;
    showToast(`✅ ${day} तारीख: ${milk} kg जोड़ा गया!`);
    dayInp().value = '';
    milkInp().value = '';
    dayInp().focus();
    render();
    await persistMonth();
}

async function deleteEntry(day) {
    delete currentData[day];
    showToast(`🗑️ ${day} तारीख की एंट्री हटाई गई`);
    render();
    await persistMonth();
}

async function clearMonth() {
    const mo = MONTHS_HI[+monthSel().value];
    if (!confirm(`❗ ${mo} ${yearSel().value} का पूरा डेटा साफ करें?`)) return;
    currentData = {};
    currentPrice = 0;
    priceEl().value = '';
    render();
    try {
        await monthDocRef().delete();
        showToast('🗑️ महीने का डेटा साफ हो गया');
    } catch (e) {
        showToast('⚠️ Clear नहीं हुआ: ' + e.message);
    }
}

// ==========================================================================
//  RENDER
// ==========================================================================

function render() {
    const data = currentData;
    const days = Object.keys(data).map(Number).sort((a, b) => a - b);
    tableBody().innerHTML = '';

    const empty = document.getElementById('emptyState');
    const table = document.getElementById('milkTable');
    const wrapper = document.getElementById('tableWrapper');
    wrapper.style.display = 'block';

    if (days.length === 0) {
        empty.style.display = 'block';
        table.style.display = 'none';
    } else {
        empty.style.display = 'none';
        table.style.display = 'table';

        days.forEach((d, idx) => {
            const tr = document.createElement('tr');
            tr.style.animationDelay = `${idx * 0.04}s`;
            tr.style.animation = 'fadeUp 0.3s ease both';
            const dateObj = new Date(+yearSel().value, +monthSel().value, d);
            const weekday = dateObj.toLocaleDateString('hi-IN', { weekday: 'short' });
            tr.innerHTML = `
        <td><span class="day-badge">${d}</span></td>
        <td>${weekday}, ${d} ${MONTHS_HI[+monthSel().value]}</td>
        <td><span class="milk-value">${data[d].toFixed(2)} kg</span></td>
        <td><button class="btn btn-delete" onclick="deleteEntry(${d})">✕ हटाएं</button></td>
      `;
            tableBody().appendChild(tr);
        });
    }
    updateStats();
}

function updateStats() {
    const data = currentData;
    const days = Object.keys(data).map(Number);
    const total = days.reduce((s, d) => s + data[d], 0);
    const count = days.length;
    const avg = count > 0 ? total / count : 0;
    const price = currentPrice;

    animateValue('totalKg', total.toFixed(2));
    animateValue('daysEntered', count);
    animateValue('avgPerDay', avg.toFixed(2));

    const amtEl = document.getElementById('totalAmount');
    amtEl.textContent = price > 0 ? '₹' + (total * price).toFixed(2) : '—';
}

function animateValue(id, newVal) {
    const el = document.getElementById(id);
    if (!el || el.textContent === String(newVal)) return;
    el.style.transform = 'scale(1.18)';
    el.style.color = 'var(--accent)';
    el.textContent = newVal;
    setTimeout(() => { el.style.transform = ''; el.style.color = ''; }, 300);
}

// ==========================================================================
//  LOADING STATE
// ==========================================================================

function showLoading(on) {
    const ls = document.getElementById('loadingState');
    const tw = document.getElementById('tableWrapper');
    if (on) { ls.style.display = 'flex'; tw.style.display = 'none'; }
    else { ls.style.display = 'none'; tw.style.display = 'block'; }
}

// ==========================================================================
//  ERROR / TOAST
// ==========================================================================

function showError(msg) {
    const el = errorMsgEl();
    el.textContent = msg;
    el.style.opacity = '1';
    setTimeout(() => { el.style.opacity = '0'; el.textContent = ''; }, 3000);
}
function clearError() { if (errorMsgEl()) errorMsgEl().textContent = ''; }

let toastTimer;
function showToast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2500);
}

// ==========================================================================
//  PDF DOWNLOAD
// ==========================================================================

async function downloadPDF() {
    const data = currentData;
    const days = Object.keys(data).map(Number).sort((a, b) => a - b);

    if (days.length === 0) { showToast('⚠️ पहले कुछ एंट्री डालें!'); return; }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const mo = MONTHS_HI[+monthSel().value];
    const yr = yearSel().value;
    const price = currentPrice;
    const total = days.reduce((s, d) => s + data[d], 0);
    const avg = total / days.length;
    const uname = currentUser?.displayName || '';

    const C_DARK = [9, 13, 26];
    const C_ACCENT = [74, 158, 255];
    const C_PURPLE = [168, 85, 247];
    const C_GREEN = [34, 211, 165];
    const C_WHITE = [232, 240, 255];
    const C_MUTED = [136, 153, 187];
    const C_HEADER_BG = [15, 26, 46];
    const W = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();

    doc.setFillColor(...C_DARK);
    doc.rect(0, 0, W, H, 'F');

    doc.setFillColor(...C_ACCENT); doc.rect(0, 0, W / 3, 3, 'F');
    doc.setFillColor(...C_PURPLE); doc.rect(W / 3, 0, W / 3, 3, 'F');
    doc.setFillColor(...C_GREEN); doc.rect((W / 3) * 2, 0, W / 3, 3, 'F');

    doc.setFillColor(...C_HEADER_BG);
    doc.roundedRect(10, 8, W - 20, uname ? 42 : 36, 4, 4, 'F');

    doc.setFontSize(22);
    doc.setTextColor(...C_WHITE);
    doc.setFont('helvetica', 'bold');
    doc.text('MILK TRACKER', W / 2, 22, { align: 'center' });

    doc.setFontSize(11);
    doc.setTextColor(...C_MUTED);
    doc.setFont('helvetica', 'normal');
    doc.text(`Dudh Hisaab Kitaab — ${mo} ${yr}`, W / 2, 31, { align: 'center' });
    doc.text(`Report generated: ${new Date().toLocaleDateString('en-IN')}`, W / 2, 38, { align: 'center' });

    let boxStartY = 52;
    if (uname) {
        doc.setFontSize(9);
        doc.setTextColor(...C_ACCENT);
        doc.text(`User: ${uname}`, W / 2, 45, { align: 'center' });
        boxStartY = 58;
    }

    const bw = (W - 20 - 6 * 3) / 4;
    const boxes = [
        { label: 'Total Milk (kg)', value: total.toFixed(2) + ' kg', color: C_ACCENT },
        { label: 'Days Entered', value: String(days.length), color: C_PURPLE },
        { label: 'Avg / Day (kg)', value: avg.toFixed(2) + ' kg', color: C_GREEN },
        { label: 'Total Amount', value: price > 0 ? 'Rs.' + (total * price).toFixed(2) : '—', color: [249, 168, 37] },
    ];
    boxes.forEach((b, i) => {
        const bx = 10 + i * (bw + 6);
        doc.setFillColor(...C_HEADER_BG);
        doc.roundedRect(bx, boxStartY, bw, 20, 3, 3, 'F');
        doc.setDrawColor(...b.color); doc.setLineWidth(0.6);
        doc.roundedRect(bx, boxStartY, bw, 20, 3, 3, 'S');
        doc.setFontSize(8); doc.setTextColor(...C_MUTED); doc.setFont('helvetica', 'normal');
        doc.text(b.label, bx + bw / 2, boxStartY + 7, { align: 'center' });
        doc.setFontSize(11); doc.setTextColor(...b.color); doc.setFont('helvetica', 'bold');
        doc.text(b.value, bx + bw / 2, boxStartY + 15, { align: 'center' });
    });

    if (price > 0) {
        doc.setFontSize(8.5); doc.setTextColor(...C_MUTED); doc.setFont('helvetica', 'italic');
        doc.text(`* Price used: Rs.${price} per kg`, 10, boxStartY + 26);
    }

    const tableRows = days.map((d, idx) => {
        const dateObj = new Date(+yr, +monthSel().value, d);
        const weekday = dateObj.toLocaleDateString('en-IN', { weekday: 'short' });
        return [String(idx + 1), d + ' ' + mo.slice(0, 3) + ' ' + yr, weekday,
        data[d].toFixed(2) + ' kg',
        price > 0 ? 'Rs.' + (data[d] * price).toFixed(2) : '—'];
    });
    tableRows.push(['', 'TOTAL', '', total.toFixed(2) + ' kg',
        price > 0 ? 'Rs.' + (total * price).toFixed(2) : '—']);

    doc.autoTable({
        startY: boxStartY + (price > 0 ? 30 : 26),
        head: [['#', 'Date', 'Day', 'Milk (kg)', 'Amount']],
        body: tableRows,
        theme: 'plain',
        styles: {
            font: 'helvetica', fontSize: 9, textColor: [200, 215, 240],
            cellPadding: 4, lineColor: [30, 45, 75], lineWidth: 0.3, fillColor: [9, 13, 26]
        },
        headStyles: { fillColor: [15, 26, 46], textColor: [136, 153, 187], fontStyle: 'bold', fontSize: 8 },
        alternateRowStyles: { fillColor: [12, 18, 35] },
        didParseCell(d) {
            if (d.row.index === tableRows.length - 1) {
                d.cell.styles.fontStyle = 'bold';
                d.cell.styles.textColor = [74, 158, 255];
                d.cell.styles.fillColor = [15, 26, 46];
            }
        },
        columnStyles: {
            0: { cellWidth: 10, halign: 'center' }, 2: { cellWidth: 20, halign: 'center' },
            3: { halign: 'right' }, 4: { halign: 'right' }
        },
        margin: { left: 10, right: 10 },
    });

    const finalY = doc.lastAutoTable.finalY + 8;
    doc.setFontSize(7.5); doc.setTextColor(...C_MUTED); doc.setFont('helvetica', 'normal');
    doc.text('Milk Tracker App – Generated automatically', W / 2, finalY, { align: 'center' });

    const pages = doc.internal.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
        doc.setPage(p);
        doc.setFillColor(...C_ACCENT); doc.rect(0, H - 2, W / 3, 2, 'F');
        doc.setFillColor(...C_PURPLE); doc.rect(W / 3, H - 2, W / 3, 2, 'F');
        doc.setFillColor(...C_GREEN); doc.rect((W / 3) * 2, H - 2, W / 3, 2, 'F');
    }

    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `Milk_Tracker_${mo}_${yr}.pdf`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    showToast('📄 PDF download ho gaya!');
}
