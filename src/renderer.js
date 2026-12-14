let rawRows = [];
let charts = {};

function normalizeKey(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function pickField(normRow, candidates, fallback = '') {
  for (const cand of candidates) {
    const k = normalizeKey(cand);
    if (k in normRow) {
      const val = normRow[k];
      if (val !== undefined && val !== null && String(val).trim() !== '' && String(val).trim() !== '-') {
        return val;
      }
    }
  }
  return fallback;
}

function toNumber(val) {
  if (typeof val === 'number') return isFinite(val) ? val : 0;
  if (val === null || val === undefined || val === '') return 0;

  let str = String(val).replace(/[R$\s%]/g, '').trim();
  if (!str || str === '-') return 0;

  let negative = false;
  if (/^\(.*\)$/.test(str)) {
    negative = true;
    str = str.slice(1, -1).trim();
  }

  if (str.includes(',') && str.includes('.')) {
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (str.includes(',')) {
    str = str.replace(',', '.');
  }

  const num = parseFloat(str);
  if (isNaN(num) || !isFinite(num)) return 0;
  return negative ? -Math.abs(num) : num;
}

function formatBRL(val) {
  return (isFinite(val) ? val : 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
}

function parseDate(val) {
  if (!val) return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;

  const str = String(val).trim();
  const datePart = str.split(/[T\s]/)[0];

  const brMatch = datePart.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (brMatch) {
    const d = new Date(Number(brMatch[3]), Number(brMatch[2]) - 1, Number(brMatch[1]));
    return isNaN(d.getTime()) ? null : d;
  }

  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

function buildNormalizedLookup(raw) {
  const map = {};
  Object.keys(raw || {}).forEach((k) => {
    const nk = normalizeKey(k);
    if (nk && !(nk in map)) {
      map[nk] = raw[k];
    }
  });
  return map;
}

function normalizeRow(raw) {
  const r = buildNormalizedLookup(raw);

  const valorTotal = toNumber(
    pickField(r, ['Valor Total do Item (R$)', 'Valor Total', 'Total Item', 'Valor Total Item'])
  );
  const precoUnit = toNumber(
    pickField(r, ['Preço Unitário (R$)', 'Preco Unitario', 'Valor Unitario'])
  );
  const qtd = toNumber(pickField(r, ['Qtd.', 'Qtd', 'Quantidade'])) || 1;
  const valorCalculado = valorTotal > 0 ? valorTotal : precoUnit * qtd;

  const custoUnit = toNumber(pickField(r, ['Custo Unitário (R$)', 'Custo Unitario', 'Custo']));
  const frete = toNumber(pickField(r, ['Frete Cobrado (R$)', 'Frete Cobrado', 'Frete']));
  const impostos = toNumber(pickField(r, ['Impostos (R$)', 'Impostos', 'Imposto']));
  const taxaMaq = toNumber(pickField(r, ['Taxa Maquininha (R$)', 'Taxa Maquininha', 'Taxa Cartao']));
  const comissao = toNumber(pickField(r, ['Comissão (R$)', 'Comissao', 'Valor Comissao']));

  const lucroRaw = pickField(r, ['Lucro (R$)', 'Lucro'], null);
  const lucro = lucroRaw !== null
    ? toNumber(lucroRaw)
    : valorCalculado - custoUnit * qtd - impostos - taxaMaq - comissao;

  const margemRaw = pickField(r, ['Margem (%)', 'Margem'], null);
  let margem;
  if (margemRaw !== null) {
    const mNum = toNumber(margemRaw);
    margem = (typeof margemRaw === 'number' && Math.abs(mNum) <= 1 && mNum !== 0)
      ? mNum * 100
      : mNum;
  } else {
    margem = valorCalculado > 0 ? (lucro / valorCalculado) * 100 : 0;
  }

  const dataVendaRaw = pickField(r, ['Data e Hora da Venda', 'Data da Venda', 'Data Venda', 'Data']);
  const dataVenda = parseDate(dataVendaRaw);
  const dataVendaStr = dataVenda
    ? dataVenda.toLocaleDateString('pt-BR')
    : String(dataVendaRaw || '-').split(' ')[0] || '-';

  const dataPrevista = parseDate(pickField(r, ['Data Prevista', 'Previsao Entrega']));
  const dataEfetiva = parseDate(pickField(r, ['Data Efetiva', 'Data Entrega']));
  const atrasada = Boolean(dataPrevista && dataEfetiva && dataEfetiva > dataPrevista);

  const motivoDevolucao = String(
    pickField(r, ['Motivo Troca / Devolução', 'Motivo Troca Devolucao', 'Motivo Devolucao', 'Motivo'])
  ).trim();
  const statusEntrega = String(
    pickField(r, ['Status da Venda / Entrega', 'Status Venda Entrega', 'Status Entrega', 'Status'])
  ).trim();
  const statusPgto = String(
    pickField(r, ['Status do Pagamento', 'Status Pagamento', 'Situacao Pagamento'])
  ).trim();

  const isDevolvida = motivoDevolucao !== '' || /devolv|troca|cancelad/i.test(statusEntrega);
  const isInadimplente =
    /atrasad|recusad|inadimpl|cancelad/i.test(statusPgto) ||
    (/pendente/i.test(statusPgto) && /entregue/i.test(statusEntrega));

  const filial = String(
    pickField(r, ['Filial / Loja', 'Filial Loja', 'Filial', 'Loja', 'Unidade'], 'Não Informada')
  ).trim() || 'Não Informada';

  const canal = String(
    pickField(r, ['Canal de Venda', 'Canal Venda', 'Canal', 'Origem Venda'], 'Não Informado')
  ).trim() || 'Não Informado';

  const vendedor = String(
    pickField(r, ['Vendedor Responsável', 'Vendedor Responsavel', 'Vendedor', 'Consultor'], 'Sem Vendedor')
  ).trim() || 'Sem Vendedor';

  const categoria = String(
    pickField(r, ['Categoria', 'Departamento', 'Grupo'], 'Sem Categoria')
  ).trim() || 'Sem Categoria';

  const descricao = String(
    pickField(r, ['Descrição', 'Descricao', 'Produto', 'Item'], 'Sem Descrição')
  ).trim() || 'Sem Descrição';

  const sku = String(
    pickField(r, ['Código (SKU)', 'Codigo SKU', 'SKU', 'Codigo'], '-')
  ).trim() || '-';

  return {
    pedido: String(pickField(r, ['Nº do Pedido', 'N do Pedido', 'Numero do Pedido', 'Pedido'], '-')).trim() || '-',
    dataVenda,
    dataVendaStr,
    filial,
    canal,
    cliente: String(pickField(r, ['Nome / Razão Social', 'Nome Razao Social', 'Cliente', 'Nome'], '-')).trim(),
    cidade: String(pickField(r, ['Cidade', 'Municipio'], '-')).trim(),
    sku,
    descricao,
    categoria,
    marca: String(pickField(r, ['Marca / Fabricante', 'Marca Fabricante', 'Marca'], 'Sem Marca')).trim() || 'Sem Marca',
    qtd,
    precoUnit,
    descontoPct: toNumber(pickField(r, ['Desconto (%)', 'Desconto', 'Desc (%)'])),
    valorTotal: valorCalculado,
    custoTotal: custoUnit * qtd,
    frete,
    impostos,
    taxaMaq,
    taxaMaqPct: toNumber(pickField(r, ['Taxa Maquininha (%)', 'Taxa Maquininha'])),
    lucro,
    margem,
    formaPgto: String(pickField(r, ['Forma de Pagamento', 'Pagamento'], '-')).trim(),
    parcelas: toNumber(pickField(r, ['Nº de Parcelas', 'N de Parcelas', 'Parcelas'])) || 1,
    statusPgto: statusPgto || '-',
    tipoEntrega: String(pickField(r, ['Tipo de Entrega', 'Entrega'], '-')).trim(),
    atrasada,
    statusEntrega: statusEntrega || '-',
    montagem: /^(sim|s|true|1)$/i.test(String(pickField(r, ['Montagem Contratada?', 'Montagem Contratada', 'Montagem'])).trim()),
    garantiaEstendida: /^(sim|s|true|1)$/i.test(String(pickField(r, ['Garantia Estendida?', 'Garantia Estendida', 'Garantia'])).trim()),
    motivoDevolucao,
    isDevolvida,
    isInadimplente,
    vendedor,
    comissao
  };
}

function populateFilters(data) {
  const fillSelect = (id, values) => {
    const sel = document.getElementById(id);
    const current = sel.value;
    sel.innerHTML = '<option value="ALL">Todos(as)</option>';
    [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')).forEach((v) => {
      const opt = document.createElement('option');
      opt.value = v;
      opt.textContent = v;
      sel.appendChild(opt);
    });
    if ([...sel.options].some((o) => o.value === current)) {
      sel.value = current;
    } else {
      sel.value = 'ALL';
    }
  };

  fillSelect('filter-filial', data.map((d) => d.filial));
  fillSelect('filter-canal', data.map((d) => d.canal));
  fillSelect('filter-vendedor', data.map((d) => d.vendedor));
  fillSelect('filter-categoria', data.map((d) => d.categoria));
}

function getFilteredData() {
  const filial = document.getElementById('filter-filial').value;
  const canal = document.getElementById('filter-canal').value;
  const vendedor = document.getElementById('filter-vendedor').value;
  const categoria = document.getElementById('filter-categoria').value;

  return rawRows.filter((r) =>
    (filial === 'ALL' || r.filial === filial) &&
    (canal === 'ALL' || r.canal === canal) &&
    (vendedor === 'ALL' || r.vendedor === vendedor) &&
    (categoria === 'ALL' || r.categoria === categoria)
  );
}

function renderTopRanking(containerId, items, totalFaturamento) {
  const el = document.getElementById(containerId);
  if (!el) return;

  if (!items.length || totalFaturamento <= 0) {
    el.innerHTML = '<div class="alert-item warning"><span>Sem dados suficientes para ranking.</span></div>';
    return;
  }

  el.innerHTML = items.slice(0, 6).map((item, idx) => {
    const share = (item.fat / totalFaturamento) * 100;
    const cls = idx === 0 ? 'alert-item' : 'alert-item warning';
    return `
      <div class="${cls}">
        <strong>#${idx + 1} ${item.name} — ${formatBRL(item.fat)} (${share.toFixed(1)}%)</strong>
        <span>${item.count} venda(s) • Lucro: ${formatBRL(item.lucro)} (${item.margem.toFixed(1)}%) • Desc.: ${item.descMedio.toFixed(1)}%</span>
      </div>
    `;
  }).join('');
}

function analyzeBusiness(rows) {
  if (!rows || rows.length === 0) {
    document.getElementById('anomalies-tbody').innerHTML =
      '<tr><td colspan="10">Nenhuma linha encontrada para os filtros selecionados.</td></tr>';
    return;
  }

  const totalFaturamento = rows.reduce((s, r) => s + r.valorTotal, 0);
  const totalLucro = rows.reduce((s, r) => s + r.lucro, 0);
  const margemMedia = totalFaturamento > 0 ? (totalLucro / totalFaturamento) * 100 : 0;
  const descontoMedio = rows.reduce((s, r) => s + r.descontoPct, 0) / rows.length;
  const pedidosUnicos = new Set(rows.map((r) => r.pedido).filter((p) => p !== '-')).size || rows.length;
  const ticketMedio = totalFaturamento / pedidosUnicos;

  const devolvidos = rows.filter((r) => r.isDevolvida);
  const atrasados = rows.filter((r) => r.atrasada);
  const prejuizoRows = rows.filter((r) => r.lucro < 0);
  const margemBaixaRows = rows.filter((r) => r.lucro >= 0 && r.margem < 10);
  const inadimplentes = rows.filter((r) => r.isInadimplente);

  document.getElementById('kpi-faturamento').textContent = formatBRL(totalFaturamento);
  document.getElementById('kpi-pedidos').textContent = `${pedidosUnicos} pedidos (${rows.length} linhas)`;
  document.getElementById('kpi-lucro').textContent = formatBRL(totalLucro);
  document.getElementById('kpi-margem').textContent = `Margem líquida: ${margemMedia.toFixed(1)}%`;
  document.getElementById('kpi-ticket').textContent = formatBRL(ticketMedio);
  document.getElementById('kpi-desconto').textContent = `Desconto médio: ${descontoMedio.toFixed(1)}%`;
  document.getElementById('kpi-devolucao').textContent = `${((devolvidos.length / rows.length) * 100).toFixed(1)}%`;
  document.getElementById('kpi-atraso').textContent = `Entregas atrasadas: ${((atrasados.length / rows.length) * 100).toFixed(1)}%`;

  const groupBy = (key) => {
    const map = {};
    rows.forEach((r) => {
      const k = r[key] || 'Não Informado';
      if (!map[k]) {
        map[k] = { name: k, fat: 0, lucro: 0, count: 0, descSum: 0, dev: 0, atraso: 0 };
      }
      map[k].fat += r.valorTotal;
      map[k].lucro += r.lucro;
      map[k].count += 1;
      map[k].descSum += r.descontoPct;
      if (r.isDevolvida) map[k].dev += 1;
      if (r.atrasada) map[k].atraso += 1;
    });
    return Object.values(map).map((g) => ({
      ...g,
      margem: g.fat > 0 ? (g.lucro / g.fat) * 100 : 0,
      descMedio: g.descSum / g.count,
      taxaDev: (g.dev / g.count) * 100
    }));
  };

  const lojas = groupBy('filial').sort((a, b) => b.fat - a.fat);
  const canais = groupBy('canal').sort((a, b) => b.fat - a.fat);
  const categorias = groupBy('categoria').sort((a, b) => b.fat - a.fat);
  const vendedores = groupBy('vendedor').sort((a, b) => b.fat - a.fat);
  const skus = groupBy('descricao');

  renderTopRanking('top-lojas-list', lojas, totalFaturamento);
  renderTopRanking('top-canais-list', canais, totalFaturamento);
  renderTopRanking('top-vendedores-list', vendedores, totalFaturamento);

  const alerts = [];

  if (prejuizoRows.length > 0) {
    const perdaTotal = prejuizoRows.reduce((s, r) => s + Math.abs(r.lucro), 0);
    alerts.push({
      level: 'danger',
      title: `${prejuizoRows.length} linha(s) com PREJUÍZO (Lucro < R$ 0)`,
      desc: `Prejuízo acumulado de ${formatBRL(perdaTotal)}. Verifique descontos, impostos e taxas de maquininha.`
    });
  }

  if (inadimplentes.length > 0) {
    const valorRisco = inadimplentes.reduce((s, r) => s + r.valorTotal, 0);
    alerts.push({
      level: 'danger',
      title: `${inadimplentes.length} venda(s) com risco financeiro / pagamento`,
      desc: `Total de ${formatBRL(valorRisco)} com status de pagamento crítico ou pendente em entrega.`
    });
  }

  if (margemBaixaRows.length > 0) {
    alerts.push({
      level: 'warning',
      title: `${margemBaixaRows.length} venda(s) com margem baixa (< 10%)`,
      desc: `Itens com baixa rentabilidade. Revise descontos e custos adicionais.`
    });
  }

  if (atrasados.length > 0) {
    alerts.push({
      level: 'warning',
      title: `${atrasados.length} entrega(s) após a Data Prevista`,
      desc: `${((atrasados.length / rows.length) * 100).toFixed(1)}% dos registros tiveram Data Efetiva superior à Data Prevista.`
    });
  }

  const vendedorDescontoAlto = vendedores.find((v) => v.count >= 2 && v.descMedio > descontoMedio + 5);
  if (vendedorDescontoAlto) {
    alerts.push({
      level: 'warning',
      title: `Desconto elevado em ${vendedorDescontoAlto.name}`,
      desc: `Média de ${vendedorDescontoAlto.descMedio.toFixed(1)}% de desconto (média geral: ${descontoMedio.toFixed(1)}%).`
    });
  }

  document.getElementById('alert-count').textContent = `${alerts.length} alerta(s)`;
  const alertsContainer = document.getElementById('alerts-list');
  alertsContainer.innerHTML = alerts.length
    ? alerts.map((a) => `<div class="alert-item ${a.level === 'warning' ? 'warning' : ''}"><strong>${a.title}</strong><span>${a.desc}</span></div>`).join('')
    : `<ul class="swot-list strength"><li>Nenhuma anomalia crítica detectada nos filtros atuais.</li></ul>`;

  const strengths = [];
  if (lojas[0] && totalFaturamento > 0) {
    strengths.push(`<strong>Loja Campeã:</strong> "${lojas[0].name}" lidera o faturamento com ${formatBRL(lojas[0].fat)} (${((lojas[0].fat / totalFaturamento) * 100).toFixed(1)}%).`);
  }
  if (canais[0] && totalFaturamento > 0) {
    strengths.push(`<strong>Canal Campeão:</strong> "${canais[0].name}" responde por ${((canais[0].fat / totalFaturamento) * 100).toFixed(1)}% do faturamento (${formatBRL(canais[0].fat)}).`);
  }
  if (vendedores[0]) {
    strengths.push(`<strong>Vendedor Campeão:</strong> ${vendedores[0].name} lidera em faturamento com ${formatBRL(vendedores[0].fat)} e lucro de ${formatBRL(vendedores[0].lucro)}.`);
  }
  const topLucroCat = [...categorias].sort((a, b) => b.lucro - a.lucro)[0];
  if (topLucroCat) {
    strengths.push(`<strong>Categoria Mais Lucrativa:</strong> "${topLucroCat.name}" soma ${formatBRL(topLucroCat.lucro)} de lucro (margem ${topLucroCat.margem.toFixed(1)}%).`);
  }

  const weaknesses = [];
  const piorLoja = [...lojas].filter((l) => l.fat > 0).sort((a, b) => a.margem - b.margem)[0];
  if (piorLoja && piorLoja.margem < margemMedia) {
    weaknesses.push(`<strong>Margem Baixa na Loja:</strong> "${piorLoja.name}" apresenta margem de ${piorLoja.margem.toFixed(1)}%.`);
  }
  const piorCategoria = [...categorias].sort((a, b) => a.margem - b.margem)[0];
  if (piorCategoria && piorCategoria.margem < margemMedia) {
    weaknesses.push(`<strong>Margem Baixa por Categoria:</strong> "${piorCategoria.name}" está com margem de ${piorCategoria.margem.toFixed(1)}%.`);
  }
  const skuMaisDevolvido = [...skus].filter((s) => s.dev > 0).sort((a, b) => b.dev - a.dev)[0];
  if (skuMaisDevolvido) {
    weaknesses.push(`<strong>Trocas/Devoluções:</strong> "${skuMaisDevolvido.name}" concentra ${skuMaisDevolvido.dev} ocorrência(s).`);
  }
  const taxaMaqMedia = rows.reduce((s, r) => s + r.taxaMaqPct, 0) / rows.length;
  if (taxaMaqMedia > 3.5) {
    weaknesses.push(`<strong>Taxa de Maquininha Alta:</strong> Média de ${taxaMaqMedia.toFixed(2)}% impactando a margem.`);
  }

  document.getElementById('strengths-list').innerHTML = strengths.length
    ? strengths.map((s) => `<li>${s}</li>`).join('')
    : '<li>Dados insuficientes para destacar pontos fortes.</li>';

  document.getElementById('weaknesses-list').innerHTML = weaknesses.length
    ? weaknesses.map((w) => `<li>${w}</li>`).join('')
    : '<li>Nenhum ponto fraco relevante detectado.</li>';

  renderCharts(categorias, canais, vendedores, devolvidos);
  renderAnomaliesTable(rows);
}

function renderCharts(categorias, canais, vendedores, devolvidos) {
  if (typeof Chart === 'undefined') return;
  Object.values(charts).forEach((c) => c && c.destroy());
  charts = {};

  const currencyTick = {
    callback: (val) => Number(val).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0
    })
  };

  const currencyTooltip = {
    callbacks: {
      label: (ctx) => {
        const label = ctx.dataset.label ? `${ctx.dataset.label}: ` : '';
        const v = ctx.parsed.x !== undefined && ctx.config.options.indexAxis === 'y'
          ? ctx.parsed.x
          : ctx.parsed.y;
        return `${label}${formatBRL(v)}`;
      }
    }
  };

  const baseBarOptions = {
    responsive: true,
    maintainAspectRatio: false,
    resizeDelay: 100,
    plugins: {
      legend: {
        position: 'top',
        labels: { boxWidth: 12, padding: 12, font: { size: 11.5 } }
      },
      tooltip: currencyTooltip
    },
    scales: {
      x: {
        grid: { color: '#f1f5f9' },
        ticks: { font: { size: 11 } }
      },
      y: {
        beginAtZero: true,
        grid: { color: '#f1f5f9' },
        ticks: { ...currencyTick, font: { size: 11 } }
      }
    }
  };

  // 1. Categoria: Faturamento vs Lucro em barras agrupadas bem espaçadas
  charts.categoria = new Chart(document.getElementById('chart-categoria'), {
    type: 'bar',
    data: {
      labels: categorias.slice(0, 8).map((c) => c.name),
      datasets: [
        {
          label: 'Faturamento',
          data: categorias.slice(0, 8).map((c) => c.fat),
          backgroundColor: '#60a5fa',
          borderRadius: 6,
          barPercentage: 0.82,
          categoryPercentage: 0.72
        },
        {
          label: 'Lucro Líquido',
          data: categorias.slice(0, 8).map((c) => c.lucro),
          backgroundColor: '#1d4ed8',
          borderRadius: 6,
          barPercentage: 0.82,
          categoryPercentage: 0.72
        }
      ]
    },
    options: baseBarOptions
  });

  // 2. Canal de Venda
  charts.canal = new Chart(document.getElementById('chart-canal'), {
    type: 'doughnut',
    data: {
      labels: canais.map((c) => c.name),
      datasets: [{
        data: canais.map((c) => c.fat),
        backgroundColor: ['#2563eb', '#16a34a', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4'],
        borderWidth: 2,
        borderColor: '#ffffff'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      resizeDelay: 100,
      cutout: '58%',
      plugins: {
        legend: { position: 'right', labels: { boxWidth: 12, padding: 12, font: { size: 11.5 } } },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.label}: ${formatBRL(ctx.parsed)}`
          }
        }
      }
    }
  });

  // 3. Vendedores: barras horizontais comparando Faturamento e Lucro
  charts.vendedores = new Chart(document.getElementById('chart-vendedores'), {
    type: 'bar',
    data: {
      labels: vendedores.slice(0, 8).map((v) => v.name),
      datasets: [
        {
          label: 'Faturamento',
          data: vendedores.slice(0, 8).map((v) => v.fat),
          backgroundColor: '#86efac',
          borderRadius: 6,
          barPercentage: 0.8,
          categoryPercentage: 0.72
        },
        {
          label: 'Lucro Líquido',
          data: vendedores.slice(0, 8).map((v) => v.lucro),
          backgroundColor: '#15803d',
          borderRadius: 6,
          barPercentage: 0.8,
          categoryPercentage: 0.72
        }
      ]
    },
    options: {
      ...baseBarOptions,
      indexAxis: 'y',
      scales: {
        x: {
          beginAtZero: true,
          grid: { color: '#f1f5f9' },
          ticks: { ...currencyTick, font: { size: 11 } }
        },
        y: {
          grid: { display: false },
          ticks: { font: { size: 11 } }
        }
      }
    }
  });

  // 4. Motivos de Troca / Devolução
  const motivosMap = {};
  devolvidos.forEach((d) => {
    const m = d.motivoDevolucao || 'Devolvido/Cancelado (sem motivo)';
    motivosMap[m] = (motivosMap[m] || 0) + 1;
  });
  const motivosLabels = Object.keys(motivosMap);

  charts.devolucoes = new Chart(document.getElementById('chart-devolucoes'), {
    type: 'bar',
    data: {
      labels: motivosLabels.length ? motivosLabels : ['Sem Devoluções'],
      datasets: [{
        label: 'Ocorrências',
        data: motivosLabels.length ? Object.values(motivosMap) : [0],
        backgroundColor: '#ef4444',
        borderRadius: 6,
        maxBarThickness: 54
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      resizeDelay: 100,
      plugins: {
        legend: { display: false }
      },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 11 } } },
        y: {
          beginAtZero: true,
          grid: { color: '#f1f5f9' },
          ticks: { stepSize: 1, precision: 0, font: { size: 11 } }
        }
      }
    }
  });
}

function renderAnomaliesTable(rows) {
  const tbody = document.getElementById('anomalies-tbody');
  const anomalias = rows.filter(
    (r) => r.lucro < 0 || r.margem < 10 || r.atrasada || r.isDevolvida || r.isInadimplente
  );

  const listaExibicao = anomalias.length > 0 ? anomalias : rows;

  tbody.innerHTML = listaExibicao.slice(0, 150).map((r) => {
    const tags = [];
    if (r.lucro < 0) tags.push('<span class="tag-err">Prejuízo</span>');
    else if (r.margem < 10) tags.push('<span class="tag-err">Margem < 10%</span>');
    if (r.atrasada) tags.push('<span class="tag-err">Entrega Atrasada</span>');
    if (r.isDevolvida) tags.push(`<span class="tag-err">Devolução: ${r.motivoDevolucao || 'Sim'}</span>`);
    if (r.isInadimplente) tags.push('<span class="tag-err">Alerta Pgto</span>');
    if (tags.length === 0) tags.push('<span>Sem alerta</span>');

    return `
      <tr>
        <td><strong>${r.pedido}</strong></td>
        <td>${r.dataVendaStr}</td>
        <td>${r.filial}</td>
        <td>${r.vendedor}</td>
        <td>${r.descricao} (${r.sku})</td>
        <td>${formatBRL(r.valorTotal)}</td>
        <td>${formatBRL(r.lucro)} (${r.margem.toFixed(1)}%)</td>
        <td>${r.statusPgto}</td>
        <td>${r.statusEntrega}</td>
        <td>${tags.join(' ')}</td>
      </tr>
    `;
  }).join('');
}

function handleDataLoaded(result) {
  try {
    if (!result || !result.success) return;
    if (!Array.isArray(result.data) || result.data.length === 0) {
      document.getElementById('file-status').textContent = `Arquivo "${result.fileName}" está vazio (0 linhas).`;
      return;
    }

    const validRows = result.data.filter((row) => {
      const lookup = buildNormalizedLookup(row);
      const pedido = String(
        pickField(lookup, ['Nº do Pedido', 'N do Pedido', 'Numero do Pedido', 'Pedido'], '')
      ).trim().toUpperCase();
      return pedido !== '' && pedido !== 'TOTAIS';
    });

    rawRows = validRows.map(normalizeRow);
    const origemInfo = result.meta ? ` — ${result.meta}` : '';
    document.getElementById('file-status').textContent =
      `Arquivo ativo: ${result.fileName} (${rawRows.length} pedidos carregados)${origemInfo}`;

    populateFilters(rawRows);
    analyzeBusiness(getFilteredData());
  } catch (err) {
    console.error('Erro ao processar planilha:', err);
    document.getElementById('file-status').textContent = `Erro ao processar: ${err.message}`;
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  const initial = await window.radarAPI.loadDefaultSpreadsheet();
  handleDataLoaded(initial);

  document.getElementById('btn-load-file').addEventListener('click', async () => {
    const selected = await window.radarAPI.openFileDialog();
    handleDataLoaded(selected);
  });

  ['filter-filial', 'filter-canal', 'filter-vendedor', 'filter-categoria'].forEach((id) => {
    document.getElementById(id).addEventListener('change', () => analyzeBusiness(getFilteredData()));
  });

  document.getElementById('btn-reset-filters').addEventListener('click', () => {
    ['filter-filial', 'filter-canal', 'filter-vendedor', 'filter-categoria'].forEach((id) => {
      document.getElementById(id).value = 'ALL';
    });
    analyzeBusiness(getFilteredData());
  });
});
