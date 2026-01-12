const workspace = document.getElementById('workspace');
const svgLayer = document.getElementById('connections-layer');
const truthTableBody = document.querySelector('#truth-table tbody');
const truthTableHead = document.querySelector('#truth-table thead');
const trashCan = document.getElementById('trash-can');

const COUNTERS = { input: 0, output: 0 };
const MAX_LIMITS = { input: 4, output: 3 };
const INPUT_NAMES = ['A', 'B', 'C', 'D'];
let blocks = []; 
let connections = []; 
let dragItem = null;
let dragOffsetX = 0;
let dragOffsetY = 0;
let tempLine = null;
let startPort = null;

function getAvailableInputName() {
    const usedNames = blocks.filter(b => b.type === 'INPUT').map(b => b.name);
    for (let name of INPUT_NAMES) {
        if (!usedNames.includes(name)) return name;
    }
    return null;
}

function createBlock(type) {
    if (type === 'INPUT' && COUNTERS.input >= MAX_LIMITS.input) return alert("Максимум 4 входа!");
    if (type === 'OUTPUT' && COUNTERS.output >= MAX_LIMITS.output) return alert("Максимум 3 выхода!");

    const id = Date.now() + Math.random().toString(16).slice(2);
    const el = document.createElement('div');
    el.className = `block ${type.toLowerCase()}`;
    el.id = id;
    el.style.left = '100px';
    el.style.top = '100px';

    // Создаем отдельный контейнер для текста, чтобы не затирать порты
    const label = document.createElement('span');
    label.className = 'block-label';
    el.appendChild(label);

    let blockData = { id, type, element: el, label: label, value: 0 };

    if (type === 'INPUT') {
        blockData.name = getAvailableInputName();
        updateInputVisuals(blockData);
        addPort(el, blockData, 'output', 'output-port');
        
        el.addEventListener('click', (e) => {
            if (e.target.classList.contains('port')) return;
            blockData.value = blockData.value === 0 ? 1 : 0;
            updateInputVisuals(blockData);
            updateCircuit();
        });
        COUNTERS.input++;
    } 
    else if (type === 'OUTPUT') {
        updateOutputVisuals(blockData, 0);
        addPort(el, blockData, 'input', 'input-port single');
        COUNTERS.output++;
    } 
    else if (type === 'NOT') {
        label.innerText = 'NOT';
        addPort(el, blockData, 'input', 'input-port single');
        addPort(el, blockData, 'output', 'output-port');
    } 
    else if (type === 'AND' || type === 'OR') {
        label.innerText = type;
        addPort(el, blockData, 'input', 'input-port top', 0);
        addPort(el, blockData, 'input', 'input-port bottom', 1);
        addPort(el, blockData, 'output', 'output-port');
    }

    el.addEventListener('mousedown', startDrag);
    workspace.appendChild(el);
    blocks.push(blockData);
    updateCounters();
    updateCircuit();
}

function addPort(element, blockData, type, className, index = 0) {
    const port = document.createElement('div');
    port.className = `port ${className}`;
    port.dataset.type = type;
    port.dataset.blockId = blockData.id;
    port.dataset.index = index;

    port.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        if (type === 'output') startConnection(e, blockData, index);
    });

    port.addEventListener('mouseup', (e) => {
        e.stopPropagation();
        if (startPort && type === 'input') finishConnection(e, blockData, index);
    });

    element.appendChild(port);
}

function updateInputVisuals(block) {
    block.label.innerText = `${block.name} (${block.value})`;
    block.element.classList.toggle('on', block.value === 1);
    block.element.style.background = block.value === 1 ? '#388e3c' : '#d32f2f';
}

function updateOutputVisuals(block, val) {
    block.value = val;
    block.label.innerText = `OUT: ${val}`;
    block.element.classList.toggle('on', val === 1);
    block.element.classList.toggle('off', val === 0);
}

// --- УПРАВЛЕНИЕ ЛИНИЯМИ (ЛОГИКА БЕЗ ИЗМЕНЕНИЙ) ---

function startConnection(e, block, index) {
    startPort = { blockId: block.id, portIndex: index, element: e.target };
    tempLine = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    tempLine.setAttribute('stroke', '#FFD700');
    tempLine.setAttribute('stroke-width', '3');
    tempLine.setAttribute('fill', 'none');
    tempLine.setAttribute('stroke-dasharray', '5,5');
    svgLayer.appendChild(tempLine);

    document.addEventListener('mousemove', drawTempLine);
    document.addEventListener('mouseup', cancelConnection);
}

function drawTempLine(e) {
    if (!tempLine) return;
    const startRect = startPort.element.getBoundingClientRect();
    const workspaceRect = workspace.getBoundingClientRect();
    const x1 = startRect.left + 8 - workspaceRect.left;
    const y1 = startRect.top + 8 - workspaceRect.top;
    const x2 = e.clientX - workspaceRect.left;
    const y2 = e.clientY - workspaceRect.top;
    tempLine.setAttribute('d', `M ${x1} ${y1} C ${x1 + 50} ${y1}, ${x2 - 50} ${y2}, ${x2} ${y2}`);
}

function finishConnection(e, targetBlock, targetIndex) {
    if (!startPort || startPort.blockId === targetBlock.id) return cancelConnection();

    // Удаляем старую связь с этого конкретного входа
    connections = connections.filter(c => {
        if (c.toBlock === targetBlock.id && c.toPort === targetIndex) {
            c.pathElement.remove();
            return false;
        }
        return true;
    });

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.classList.add('connection-line');
    path.addEventListener('click', () => {
        path.remove();
        connections = connections.filter(c => c.pathElement !== path);
        updateCircuit();
    });
    svgLayer.appendChild(path);

    const conn = { fromBlock: startPort.blockId, fromPort: startPort.portIndex, toBlock: targetBlock.id, toPort: targetIndex, pathElement: path };
    connections.push(conn);
    updateLineGeometry(conn);
    cancelConnection();
    updateCircuit();
}

function cancelConnection() {
    if (tempLine) tempLine.remove();
    tempLine = null;
    startPort = null;
    document.removeEventListener('mousemove', drawTempLine);
}

// --- ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ---

function updateLineGeometry(conn) {
    const fromBlock = blocks.find(b => b.id === conn.fromBlock);
    const toBlock = blocks.find(b => b.id === conn.toBlock);
    if (!fromBlock || !toBlock) return;

    const fromEl = fromBlock.element.querySelector('.output-port');
    const toPorts = toBlock.element.querySelectorAll('.input-port');
    const toEl = toPorts[conn.toPort];

    const wr = workspace.getBoundingClientRect();
    const r1 = fromEl.getBoundingClientRect();
    const r2 = toEl.getBoundingClientRect();

    const x1 = r1.left + 8 - wr.left;
    const y1 = r1.top + 8 - wr.top;
    const x2 = r2.left + 8 - wr.left;
    const y2 = r2.top + 8 - wr.top;

    conn.pathElement.setAttribute('d', `M ${x1} ${y1} C ${x1 + 50} ${y1}, ${x2 - 50} ${y2}, ${x2} ${y2}`);
}

function startDrag(e) {
    if (e.target.classList.contains('port')) return;
    dragItem = blocks.find(b => b.id === e.currentTarget.id);
    const rect = dragItem.element.getBoundingClientRect();
    dragOffsetX = e.clientX - rect.left;
    dragOffsetY = e.clientY - rect.top;
    document.addEventListener('mousemove', onDrag);
    document.addEventListener('mouseup', endDrag);
}

function onDrag(e) {
    if (!dragItem) return;
    dragItem.element.style.left = `${e.clientX - workspace.offsetLeft - dragOffsetX}px`;
    dragItem.element.style.top = `${e.clientY - workspace.offsetTop - dragOffsetY}px`;
    connections.forEach(updateLineGeometry);
}

function endDrag() {
    if (dragItem) {
        const tr = trashCan.getBoundingClientRect();
        const br = dragItem.element.getBoundingClientRect();
        if (!(tr.y+tr.height<br.y || tr.y>br.y+br.height || tr.x+tr.width<br.x || tr.x>br.x+br.width)) {
            deleteBlock(dragItem.id);
        }
    }
    dragItem = null;
    document.removeEventListener('mousemove', onDrag);
}

function deleteBlock(id) {
    const idx = blocks.findIndex(b => b.id === id);
    const b = blocks[idx];
    connections = connections.filter(c => {
        if (c.fromBlock === id || c.toBlock === id) { c.pathElement.remove(); return false; }
        return true;
    });
    b.element.remove();
    if (b.type === 'INPUT') COUNTERS.input--;
    if (b.type === 'OUTPUT') COUNTERS.output--;
    blocks.splice(idx, 1);
    updateCounters();
    updateCircuit();
}

function updateCounters() {
    document.getElementById('input-count').innerText = COUNTERS.input;
    document.getElementById('output-count').innerText = COUNTERS.output;
}

function calculateLogic(blockId, overrides = null, visited = new Set()) {
    if (visited.has(blockId)) return 0;
    visited.add(blockId);
    const b = blocks.find(x => x.id === blockId);
    if (!b) return 0;
    if (b.type === 'INPUT') return overrides ? overrides[b.id] : b.value;

    const getIn = (pIdx) => {
        const c = connections.find(x => x.toBlock === blockId && x.toPort === pIdx);
        return c ? calculateLogic(c.fromBlock, overrides, new Set(visited)) : 0;
    };

    if (b.type === 'OUTPUT') return getIn(0);
    if (b.type === 'NOT') return getIn(0) ? 0 : 1;
    if (b.type === 'AND') return (getIn(0) && getIn(1)) ? 1 : 0;
    if (b.type === 'OR') return (getIn(0) || getIn(1)) ? 1 : 0;
    return 0;
}

function updateCircuit() {
    blocks.filter(b => b.type === 'OUTPUT').forEach(b => updateOutputVisuals(b, calculateLogic(b.id)));
    generateTruthTable();
}

function generateTruthTable() {
    truthTableHead.innerHTML = '';
    truthTableBody.innerHTML = '';
    const ins = blocks.filter(b => b.type === 'INPUT').sort((a,b) => a.name.localeCompare(b.name));
    const outs = blocks.filter(b => b.type === 'OUTPUT');
    if (!ins.length || !outs.length) return;

    const hRow = document.createElement('tr');
    ins.forEach(b => { const th = document.createElement('th'); th.innerText = b.name; hRow.appendChild(th); });
    outs.forEach((b, i) => { const th = document.createElement('th'); th.innerText = `Out${i+1}`; hRow.appendChild(th); });
    truthTableHead.appendChild(hRow);

    for (let i = 0; i < Math.pow(2, ins.length); i++) {
        const row = document.createElement('tr');
        const ovr = {};
        ins.forEach((b, j) => {
            const v = (i >> (ins.length - 1 - j)) & 1;
            ovr[b.id] = v;
            const td = document.createElement('td'); td.innerText = v; row.appendChild(td);
        });
        outs.forEach(ob => {
            const res = calculateLogic(ob.id, ovr);
            const td = document.createElement('td'); td.innerText = res;
            td.style.color = res ? 'green' : 'red';
            row.appendChild(td);
        });
        truthTableBody.appendChild(row);
    }
}