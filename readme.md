# Radar de Vendas

Sistema desktop de inteligência comercial e análise operacional de vendas desenvolvido para transformar planilhas de pedidos em indicadores claros, rankings e alertas automáticos de forma simples, local e centralizada. Reúne em um só lugar a leitura direta de arquivos Excel (`.xlsx`, `.xls` e `.csv`), o acompanhamento de faturamento e lucro líquido real, o diagnóstico de pontos fortes e fracos da operação e a auditoria de pedidos com anomalias, eliminando análises manuais demoradas em planilhas extensas.

O projeto está em constante evolução e já nasce preparado para crescer, com planos de incluir filtros por período de datas, exportação de relatórios executivos e alertas personalizados de metas e comissões, além da possibilidade de integração com outros sistemas e ERPs.

## Funcionalidades atuais

- **Leitura automática e importação flexível de planilhas:** carrega automaticamente a planilha padrão (`planilha_vendas.xlsx`) ou permite selecionar qualquer arquivo `.xlsx`, `.xls` ou `.csv`, reconhecendo abas e tabelas de vendas mesmo com variações de acentuação, pontuação ou linhas de totais.
- **Dashboard financeiro e operacional em tempo real:** exibe faturamento bruto, lucro líquido real, margem líquida média, ticket médio, desconto médio, taxa de troca/devolução e índice de entregas atrasadas.
- **Radar de alertas operacionais:** identifica automaticamente vendas com prejuízo (`Lucro < R$ 0`), pedidos com margem crítica (`< 10%`), falhas ou atrasos de pagamento, entregas fora do prazo previsto e vendedores com descontos muito acima da média.
- **Diagnóstico de pontos fortes e fracos:** destaca automaticamente a loja campeã, o canal mais rentável, a categoria líder de lucro e os vendedores de destaque, ao mesmo tempo em que aponta gargalos de rentabilidade, produtos com maior índice de devolução e custos financeiros elevados.
- **Rankings e gráficos interativos:** apresenta o ranking das lojas/filiais, canais de venda e vendedores que mais faturam e geram lucro, acompanhados de gráficos comparativos por categoria, canal, vendedor e motivos de devolução.
- **Filtros dinâmicos e auditoria de anomalias:** permite filtrar toda a análise por filial/loja, canal de venda, vendedor e categoria, listando em tabela detalhada os pedidos críticos que exigem atenção.

## Próximas implementações

- Filtro por intervalo de datas (`Data e Hora da Venda`) e comparativo entre períodos
- Exportação de relatórios gerenciais e auditoria de alertas (CSV/PDF)
- Regras configuráveis de metas por loja, vendedor e limites de desconto/margem
- Análise de receita agregada (garantia estendida, montagem e impacto de frete/comissões)

## Vantagens

A flexibilidade deste programa traz como principais benefícios um custo de manutenção baixo, funcionamento 100% local sem dependência de servidores externos ou envio de dados sensíveis para a nuvem e facilidade para realizar ajustes e evoluções conforme as regras de negócio da operação.

Muitas empresas gastam valores elevados com ferramentas complexas de BI ou dependem de planilhas manuais propensas a erros para identificar prejuízos ocultos em descontos, taxas de maquininha, fretes e devoluções. Com uma solução desktop leve, personalizável e de fácil manutenção, é possível ganhar agilidade na tomada de decisão, manter total privacidade e controle sobre os dados comerciais e adaptar os indicadores à realidade da empresa.

## Integrações

Por ter uma arquitetura modular baseada em **Electron**, **HTML/CSS/JavaScript** e **SheetJS (`xlsx`)**, o Radar de Vendas pode ser evoluído e integrado a bancos de dados locais, exportações de ERPs, sistemas de PDV e outras ferramentas internas, crescendo conforme as necessidades da empresa.

## Como executar

**Pré-requisito:** ter o [Node.js](https://nodejs.org/) instalado.

1. Instale as dependências do projeto:
   ```bash
   npm install
   ```

2. Inicie a aplicação:
   ```bash
   npm start
   ```

*(Opcional)* Coloque o arquivo `planilha_vendas.xlsx` na raiz do projeto para carregamento automático ao abrir o sistema, ou utilize o botão **Carregar Planilha (.xlsx)** na interface.

## Aviso

Este projeto foi desenvolvido apenas para fins educacionais e demonstrativos, como parte do meu portfólio e para apresentação em entrevistas. Não é um produto comercial e precisa de ajustes para funcionamento em ambiente de produção.

Todos os dados exibidos no sistema (nomes de clientes, vendedores, pedidos, valores, SKUs etc.) são fictícios.

Caso tenha interesse em uma versão personalizada do sistema, entre em contato com o desenvolvedor.

## Licença

Todos os direitos reservados.