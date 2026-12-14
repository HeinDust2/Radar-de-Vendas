const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const XLSX = require('xlsx');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 480,
    minHeight: 420,
    resizable: true,
    backgroundColor: '#f4f6f9',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));
}

// Procura uma Tabela do Excel (ListObject / Table) chamada "Vendas" em qualquer aba
function findExcelTableNamed(workbook, targetName) {
  const normalizedTarget = targetName.trim().toLowerCase();

  for (const sheetName of workbook.SheetNames) {
    const ws = workbook.Sheets[sheetName];
    const tables = ws && ws['!tables'];
    if (Array.isArray(tables)) {
      const found = tables.find(
        (t) => String(t.name || t.displayName || '').trim().toLowerCase() === normalizedTarget
      );
      if (found && found.ref) {
        return { sheetName, ws, ref: found.ref, sourceType: `Tabela "${found.name || targetName}"` };
      }
    }
  }
  return null;
}

function parseExcelFile(filePath) {
  const workbook = XLSX.readFile(filePath, { cellDates: true });

  // 1. Tenta localizar Tabela do Excel chamada "Vendas"
  const excelTable = findExcelTableNamed(workbook, 'Vendas');
  if (excelTable) {
    const rows = XLSX.utils.sheet_to_json(excelTable.ws, {
      range: excelTable.ref,
      defval: ''
    });
    return {
      rows,
      meta: `${excelTable.sourceType} na aba "${excelTable.sheetName}" (${excelTable.ref})`
    };
  }

  // 2. Caso contrário, escolhe a aba "Vendas" (se existir) ou a primeira aba
  const vendasSheetName = workbook.SheetNames.find(
    (name) => String(name).trim().toLowerCase() === 'vendas'
  );
  const sheetName = vendasSheetName || workbook.SheetNames[0];
  const ws = workbook.Sheets[sheetName];

  // Lê como matriz para inspecionar as linhas 1, 2 e 3
  const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

  // Como os dados começam na linha 3 em diante (índice 2), o cabeçalho fica na linha 2 (índice 1)
  // Se a linha 2 estiver vazia, tenta a linha 1 (índice 0) ou linha 3 (índice 2)
  let headerRowIndex = 1;
  const row2HasCols = Array.isArray(matrix[1]) && matrix[1].some((c) => String(c).trim() !== '');
  if (!row2HasCols) {
    if (Array.isArray(matrix[0]) && matrix[0].some((c) => String(c).trim() !== '')) {
      headerRowIndex = 0;
    } else if (Array.isArray(matrix[2]) && matrix[2].some((c) => String(c).trim() !== '')) {
      headerRowIndex = 2;
    }
  }

  // sheet_to_json com `range: headerRowIndex` usa exatamente `headerRowIndex` como cabeçalho
  // e começa os registros na linha imediatamente seguinte (com headerRowIndex = 1 -> começa na linha 3)
  const rows = XLSX.utils.sheet_to_json(ws, {
    range: headerRowIndex,
    defval: ''
  });

  return {
    rows,
    meta: `Aba "${sheetName}" (cabeçalho na linha ${headerRowIndex + 1}, dados a partir da linha ${headerRowIndex + 2})`
  };
}

app.whenReady().then(() => {
  createWindow();

  ipcMain.handle('load-default-spreadsheet', async () => {
    const defaultPath = path.join(__dirname, 'planilha_vendas.xlsx');
    if (fs.existsSync(defaultPath)) {
      const parsed = parseExcelFile(defaultPath);
      return {
        success: true,
        fileName: 'planilha_vendas.xlsx',
        meta: parsed.meta,
        data: parsed.rows
      };
    }
    return { success: false };
  });

  ipcMain.handle('open-file-dialog', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: 'Selecionar Planilha de Vendas',
      filters: [{ name: 'Planilhas', extensions: ['xlsx', 'xls', 'csv'] }],
      properties: ['openFile']
    });

    if (canceled || filePaths.length === 0) return { success: false };
    const filePath = filePaths[0];
    const parsed = parseExcelFile(filePath);
    return {
      success: true,
      fileName: path.basename(filePath),
      meta: parsed.meta,
      data: parsed.rows
    };
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
