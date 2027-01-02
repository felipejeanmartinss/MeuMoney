# Regras de negócio

## Financiamentos flexíveis e benchmarks

- A importação bancária de novos financiamentos foi descontinuada. Contratos e históricos existentes são preservados; as antigas rotas de importação encaminham ao cadastro manual.
- Valores monetários são exibidos como `2.028,65` e calculados/persistidos em centavos inteiros. As projeções SAC/PRICE usam a taxa nominal anual dividida por 12 e arredondamento por parcela; não adivinham TR, seguros ou reajustes futuros.
- Todo o fluxo pode ser editado, inclusive datas, principal, juros, encargos, pagamentos e saldo. O saldo atual do contrato tem data-base própria; o usuário pode atualizá-lo explicitamente pela última parcela paga.
- A amortização ocorre depois da parcela selecionada: somente valor reduz as prestações restantes; somente quantidade antecipa o principal das últimas N parcelas; ambos aplicam o valor informado no prazo reduzido. É uma projeção para revisão, não uma reprodução das regras de antecipação de cada banco. Exige prévia e confirmação antes de salvar.
- O recálculo automático preserva o passado e bloqueia a substituição de parcelas futuras pagas, vinculadas ou já amortizadas. A edição manual continua disponível. Taxas futuras são mantidas; fatores e valores devem ser conferidos após reajustes.
- Vínculos de pagamentos são apenas históricos. Um lançamento pode aparecer em uma única parcela, deve pertencer ao usuário e usar a moeda do contrato; novos vínculos aceitam despesas ativas realizadas. Vínculos existentes podem ser preservados mesmo se a movimentação depois for inativada. Editar/excluir parcela ou desvincular nunca altera o extrato; excluir o lançamento desfaz a referência automaticamente.
- O salvamento do contrato/fluxo é atômico, protegido por proprietário e versão. Campos históricos de origem e FGTS são mantidos; componentes de encargos são preservados quando seu total não foi alterado. Quando o total de encargos é editado, passa a ser uma rubrica consolidada.
- Os cards exibem total pago, saldo devedor e parcelas quitadas/amortizadas sobre o prazo original. Total pago considera valores efetivamente marcados como pagos, incluindo amortizações pagas, sem duplicação de vínculos bancários.
- Benchmarks usam meses encerrados e a mesma janela para ativo/classe e referências. A primeira versão compara posições em BRL; toda posição selecionada, inclusive arquivada, exige histórico completo e avaliações nos fechamentos mensais de abertura e término. Lacunas não viram zero nem repetição de cotações antigas.
- O retorno mensal usa Dietz modificado: resultado = saldo final − saldo inicial − aportes + resgates + rendimentos distribuídos; capital pondera os fluxos externos pelos dias restantes após sua data. Retornos mensais são compostos. Retorno real = (1 + retorno)/(1 + IPCA) − 1. Não se trata de TIR ou TWR diário exato.
- Séries mensais compartilhadas guardam índice, competência, retorno percentual, fonte e data da sincronização. Usuários autenticados têm somente leitura; escrita é administrativa. BCB/SGS: CDI 4391, Selic 4390, IPCA 433 e PTAX venda no fim do mês 3696 (dólar convertido em variação mensal). Ibovespa/IFIX aguardam histórico de fonte autorizada, sem dados fictícios.

## Segurança e ciclo de vida dos dados — Sprint 12

- Todo backup é versionado, pertence à sessão autenticada e inclui todas as
  tabelas funcionais sem incluir senha ou token.
- A restauração substitui os dados do usuário em uma única transação, força o
  proprietário atual e rejeita vínculos externos ou histórico inconsistente.
- A exclusão exige senha atual e confirmação explícita; não existe recuperação.
- Eventos críticos guardam apenas tipo, resultado, recurso e horário.
- Arquivos importados nunca são persistidos. Staging expira em sete dias e
  metadados terminais em noventa dias.
- Dados autenticados e respostas de API nunca entram no cache da PWA.
- Cada tabela do usuário mantém RLS, política de proprietário e privilégio mínimo.

## Identidade — Sprint 1

- Senhas existem somente no Supabase Auth e nunca são persistidas ou registradas pela aplicação.
- Cada usuário possui exatamente um perfil com o mesmo UUID de `auth.users`.
- O perfil nasce na mesma transação do cadastro por trigger do banco.
- Um usuário autenticado pode ler e editar somente o próprio perfil.
- Recuperação de senha sempre responde de forma neutra, sem confirmar a existência de uma conta.
- Redirecionamentos de autenticação são restritos a caminhos internos.
- A troca de senha encerra todas as sessões e exige novo login.

## Fundação financeira — Sprint 2

- Cada conta e categoria pertence a exatamente um usuário e só pode ser acessada por ele.
- Contas são classificadas como Pessoal ou Profissional.
- Nesta sprint, novas contas podem ser dos tipos conta corrente, poupança, dinheiro ou outra conta. Cartões e investimentos permanecem fora do fluxo de cadastro.
- O saldo inicial é obrigatório, pode ser positivo, zero ou negativo e possui data de referência obrigatória.
- Dinheiro é persistido como inteiro em unidades menores; valores de ponto flutuante não são aceitos no domínio.
- As moedas suportadas inicialmente são BRL, USD e EUR. A moeda preferencial do perfil sugere o valor inicial de novas contas; conversões acontecem somente por transferência explícita entre duas contas.
- Contas ativas não podem ser excluídas. Depois de inativada, uma conta pode ser excluída definitivamente mediante confirmação explícita; a operação remove seu histórico transacional, transferências, recorrências e importações vinculadas, e apenas desvincula cartões que a utilizavam como conta de pagamento.
- Categorias separam natureza (Receita ou Despesa) e contexto (Pessoal ou Profissional).
- Categorias iniciais são criadas automaticamente para cada usuário e partem de uma taxonomia inspirada na orientação AUVP adaptada aos contextos do MeuMoney.
- A taxonomia inicial é somente uma sugestão: todas as categorias pertencem ao usuário e podem ser editadas, inativadas e reativadas pelo proprietário.
- Uma categoria pode ser principal ou subcategoria. A hierarquia possui um único nível; pai e filha pertencem ao mesmo usuário e mantêm a mesma natureza e contexto.
- O nome é único dentro da mesma categoria principal, natureza e contexto. Assim, duas categorias principais distintas podem possuir subcategorias homônimas.
- Uma categoria principal com subcategorias ativas só pode ser inativada depois delas, evitando opções órfãs nos formulários.
- Categorias e subcategorias podem ser excluídas definitivamente. Se a categoria ou alguma subcategoria removida tiver lançamentos, recorrências, compras de cartão, orçamentos ou linhas em revisão de importação, o usuário deve escolher uma categoria ativa da mesma natureza e contexto; a realocação e a exclusão ocorrem atomicamente.
- Ao excluir uma categoria principal, suas subcategorias diretas também são removidas. Sem vínculos financeiros, nenhuma substituta é exigida, permitindo ao usuário manter uma estrutura sem categorias.
- Categorias e subcategorias podem ser criadas durante a inclusão de um lançamento e durante a revisão de uma importação, usando os mesmos grupos, natureza, contexto e validações da administração de categorias.
- Grupos podem ser editados e excluídos definitivamente. Se um grupo possuir categorias ou subcategorias, o usuário deve escolher outro grupo ativo da mesma natureza e contexto; toda a hierarquia é movida atomicamente antes da exclusão.
- A exclusão de grupo é bloqueada quando categorias principais homônimas gerariam conflito no destino. Nenhuma categoria é mesclada ou renomeada silenciosamente.
- O saldo inicial permanece como ponto de partida imutável do cálculo histórico, embora possa ser corrigido pelo usuário na edição da conta.

## Movimentações financeiras — Sprint 3

- Lançamentos são exclusivamente receitas ou despesas. O valor é sempre positivo em unidades menores; o tipo define o sinal no saldo.
- Categorias de Receita só podem classificar receitas, e categorias de Despesa só podem classificar despesas. A integridade é validada no banco.
- Lançamentos ativos até hoje, inclusive previstos, participam do saldo atual. A conciliação confirma a realização, mas não é requisito para o cálculo do saldo. Inativos não afetam saldos.
- Editar conta, tipo, valor, status ou atividade não exige ajustar um saldo persistido: o saldo é recalculado a partir dos registros vigentes.
- Transferência não é receita nem despesa e não recebe categoria.
- A origem deve ser uma conta ativa. O destino pode ser outra conta ativa do mesmo usuário, inclusive em moeda diferente, ou um cartão de crédito ativo do mesmo usuário e da mesma moeda.
- Uma transferência entre contas possui duas movimentações vinculadas: saída na origem e entrada no destino. Uma transferência para cartão possui somente a saída vinculada à conta; o destino é registrado no próprio cartão.
- Na conversão entre moedas, o usuário informa o valor exato debitado na origem e o valor exato creditado no destino. Ambos são persistidos em unidades menores inteiras; a taxa exibida é apenas a razão derivada entre esses valores e não é usada para recalcular saldos.
- Criar, editar, inativar ou reativar uma transferência altera seus registros vinculados na mesma transação SQL. Uma falha reverte toda a operação.
- Transferências previstas ou inativas não afetam o saldo realizado.
- Lançamentos manuais podem ser excluídos definitivamente pelo proprietário com uma confirmação simples na própria listagem. Movimentos de investimento são removidos pela operação própria, que também reverte a posição. Lançamentos técnicos de fatura e contas a pagar continuam protegidos; transferências sem vínculo de investimento podem ser excluídas definitivamente.
- Novos lançamentos, transferências e movimentos de investimento podem ser registrados dentro do extrato da conta, reutilizando os mesmos campos, validações e serviços das rotas dedicadas.
- Um lançamento novo ou manual editado pode encaminhar seus dados validados ao cadastro de Contas a Pagar. O lançamento é salvo primeiro; a próxima ocorrência sugerida é mensal e posterior ao lançamento, enquanto frequência, término e data continuam sujeitos à confirmação explícita na etapa seguinte.
- O saldo atual é o saldo inicial mais todos os movimentos ativos com data até hoje (inclusive), no fuso de São Paulo, realizados ou previstos. O extrato usa a mesma regra.
- O saldo projetado inclui todos os lançamentos e transferências ativos registrados, sem corte de data: inclusive previsões vencidas, recorrências geradas e previsões de fatura. Regras recorrentes ainda não geradas não constituem um fluxo infinito; o usuário escolhe o horizonte em Recorrências.
- A view versionada `account_forecast_balances` usa RLS das tabelas de origem (`security_invoker`). A view antiga permanece disponível para clientes ainda não atualizados.
- Reconciliar transferência prevista conclui as duas pontas; reconciliar previsão de pagamento de cartão fecha e paga a fatura usando o mesmo lançamento. Divergência com o total da fatura bloqueia a confirmação, sem reescrever silenciosamente o débito. Desmarcar conciliação não estorna o pagamento: para isso usa-se a operação de reabertura da fatura.
- O extrato pertence à conta e combina receitas, despesas e o lado correspondente de cada transferência em ordem cronológica. O saldo linha a linha usa o realizado até ontem e passa a representar a projeção a partir de hoje; uma divisória visual separa os dois períodos.
- O cabeçalho do extrato usa o saldo consolidado da mesma visão que alimenta Contas. Se a leitura das movimentações falhar ou o saldo reconstruído divergir do consolidado, o extrato é ocultado com aviso para não apresentar um histórico parcial como correto. A listagem não depende de campos de assinatura que não utiliza.
- A página da conta mostra somente o extrato; recorrências permanecem em Recorrências e importações em Perfil > Importações.
- O extrato oferece filtros locais por data, descrição, categoria/subcategoria e valor exato de entrada ou saída; os saldos exibidos nas linhas continuam calculados sobre o histórico completo.
- Lançamentos automáticos de recorrência e de pagamento técnico de fatura podem ter a data ajustada pelo proprietário. Para recorrências, a data original da ocorrência fica em `scheduled_date`, preservando a chave idempotente mesmo depois do ajuste. O pagamento da fatura continua vinculado à fatura; a edição não altera seu valor nem reabre a fatura.
- A conciliação confirma um item realizado e ativo contra o extrato externo. Cada lado de uma transferência possui estado próprio, porque contas diferentes podem ser conciliadas em momentos diferentes.
- `reconciled_at` registra quando ocorreu a última conciliação. Alterar conta, tipo, direção, moeda, valor, data, status ou atividade remove automaticamente essa confirmação e exige nova conferência.
- Itens inativos não aparecem no extrato e não alteram o saldo realizado. Um lançamento previsto e ativo pode ser marcado como reconciliado; a mesma operação o promove atomicamente para Realizado e remove a identificação de Previsto. Transferências previstas continuam bloqueadas para preservar a consistência entre seus dois lados.

## Cartões de crédito — Sprint 4

- Uma assinatura ativa gera cobranças nas faturas abertas apenas do mês atual e do próximo quando os cartões são consultados. Cada cobrança é uma compra independente, editável e cancelável pelas ações normais da fatura. O vínculo com a assinatura e a competência original são únicos e preservados após o cancelamento; excluí-la não faz a cobrança reaparecer. Cobranças canceladas deixam de aparecer no extrato, mas permanecem no histórico para impedir recriação. A migração remove apenas cobranças antigas geradas automaticamente além desse horizonte, sem edições nem pagamentos, para recriá-las no momento certo; lançamentos futuros editados ou cancelados são preservados. Faturas fechadas ou pagas não são alteradas pela geração.
- O comprometimento e a projeção não somam novamente a assinatura quando já existe uma cobrança materializada ou cancelada para aquela competência. Alterar a regra da assinatura não reescreve automaticamente cobranças futuras já materializadas; estas são revisadas individualmente.

- Compra de cartão é despesa de consumo e exige categoria de Despesa ativa do mesmo usuário.
- Compra não altera saldo de conta. Uma transferência realizada para o cartão reduz o saldo da conta de origem e o saldo devedor atual do cartão, sem exigir vínculo com uma fatura.
- Valores são positivos e exatos em unidades menores; parcelas nunca possuem valor zero. Eventual resto da divisão fica na primeira parcela. A regra vale para novas sugestões e não altera compras existentes.
- Compra realizada até o dia de fechamento pertence ao ciclo da fatura atual; após esse dia, pertence ao seguinte. Esse ciclo não determina o mês de reconhecimento nos relatórios de competência. Dias inexistentes em um mês são limitados ao último dia real.
- A fatura mantém internamente o mês do ciclo de fechamento, mas é apresentada pelo mês imediatamente anterior ao vencimento. Assim, o ciclo que fecha e vence em janeiro aparece como fatura de dezembro, sem mover nem duplicar suas parcelas.
- O extrato do cartão aceita somente três naturezas: compra, estorno e cashback. Estorno e cashback são créditos únicos, sem categoria, parcelamento ou recorrência; reduzem a fatura e o limite comprometido e aparecem como receita apenas no relatório por competência.
- Faturas abertas, fechadas ou vencidas aceitam lançamentos únicos e correção do valor das parcelas enquanto não forem pagas. A data informada é a data real do lançamento; a fatura selecionada mantém o vínculo. O total e a previsão de pagamento pendente são recalculados na mesma operação. Faturas pagas e seus pagamentos permanecem imutáveis.
- O limite comprometido soma todas as parcelas registradas ainda pendentes ou faturadas, mesmo quando o mês futuro ainda não tem fatura. Assinaturas ativas completam os meses ainda não materializados até a última fatura cadastrada, sem recriar competências já pagas. Créditos e estornos reduzem o comprometido. Na visão de Contas, “Próximas faturas” soma somente a próxima fatura exibida de cada cartão pelo valor restante (`total - pago`), por moeda; não inclui as faturas posteriores. O limite disponível é `limite total - comprometido` e não é artificialmente liberado por transferências sem baixa das parcelas.
- O resumo dos cartões carrega todas as páginas de faturas, compras ativas e parcelas antes de calcular os totais; uma falha em qualquer página não exibe somas parciais como se fossem completas.
- Fechamento é idempotente. Uma fatura fechada ou paga impede mudanças estruturais nas compras que a compõem.
- A transferência para cartão exige conta ativa, mesmo usuário e mesma moeda. Ela não recebe categoria nem altera a competência das compras. O fluxo integral de uma fatura continua disponível quando for necessário marcar parcelas e fatura como pagas.
- Estorno de pagamento inativa a transação técnica e devolve fatura e parcelas ao estado fechado/faturado na mesma transação SQL.
- Cartões e compras não são excluídos fisicamente pela interface.
- Arquivos financeiros podem ser associados a um cartão ativo. Nesse modo, cada linha confirmada é uma compra de uma parcela, usa valor absoluto, exige categoria de Despesa e entra na fatura calculada pela data. Créditos, estornos e pagamentos não são inferidos como compras.
- Limpar o histórico de importações remove todos os jobs e dados temporários do usuário. Lançamentos, compras e assinaturas de deduplicação já confirmados são preservados; apenas a referência ao job removido é descartada.

## Recorrências — feature/recurring-transactions

- Transferências recorrentes são regras próprias, sem categoria e sem efeito de receita/despesa. Cada ocorrência gera uma transferência prevista com saída e entrada vinculadas nas duas contas. A chave `(regra, data programada)` impede duplicidade mesmo após alterar a data visível da transferência. A próxima ocorrência avança apenas depois da criação atômica das duas pontas; transferência editada ou excluída não reaparece automaticamente.
- Transferências entre contas da mesma moeda exigem valores de saída e entrada iguais. Em moedas diferentes, o usuário informa os dois valores exatos; nenhuma cotação é presumida. A geração por período inclui essas regras na mesma operação das demais recorrências, e cada regra também pode gerar uma ocorrência individual.

- Recorrências representam exclusivamente receitas ou despesas e mantêm valor positivo em unidades menores inteiras.
- As frequências disponíveis são semanal, mensal e anual. O dia da data inicial é a âncora do calendário; em meses curtos, usa-se o último dia real e a âncora volta a ser aplicada nos meses seguintes.
- A data final é opcional e inclusiva. Depois da última ocorrência válida, a recorrência é encerrada automaticamente.
- Toda ocorrência gerada é um lançamento `pending` (Previsto). Nenhuma recorrência cria um lançamento Realizado automaticamente.
- A geração é idempotente. A combinação entre recorrência e data da ocorrência é única, e chamadas repetidas ou concorrentes não criam duplicidades.
- A próxima ocorrência indica a primeira data ainda não processada pelo gerador.
- Cada regra ativa também pode gerar apenas sua próxima ocorrência pelas ações, com revisão de data e valor. A previsão guarda a data programada separada da data de lançamento ajustável.
- Ao registrar um lançamento realizado na mesma conta, categoria e natureza, com descrição semelhante, valor próximo e até 14 dias de distância de uma previsão pendente ou da próxima ocorrência de uma regra ativa, o formulário pede confirmação na conta e na página de novo lançamento. Descrições curtas como “TV” também são comparadas. Mesmo com descrições distintas, uma diferença pequena de valor e até sete dias de data pode gerar a sugestão para revisão humana. “É o mesmo” realiza a previsão existente ou gera e realiza atomicamente a próxima ocorrência, sem criar outro lançamento; “Não, criar separado” salva a despesa e mantém a recorrência intacta.
- Suspender impede novas gerações e permite reativação. Encerrar é definitivo e não permite reativação.
- Recorrências encerradas permanecem preservadas para auditoria, mas são removidas da agenda operacional e das listas por conta.
- Editar uma recorrência altera somente gerações futuras. Lançamentos previstos já gerados permanecem como registro histórico.
- Conta e categoria devem estar ativas e pertencer ao usuário autenticado; a natureza da categoria deve coincidir com a natureza da recorrência.
- Recorrências e ocorrências não são excluídas fisicamente pela interface.
- Enquanto a migração do indicador de assinatura não estiver aplicada ao banco, a agenda e as movimentações comuns continuam legíveis e editáveis; o indicador ausente é tratado como falso. A gravação sem assinatura é repetida sem esse campo. Marcar uma assinatura é bloqueado com orientação explícita, evitando salvar uma marcação que seria perdida. As assinaturas em conta só aparecem no agrupamento após a migração.

## Orçamento mensal — Sprint 6

- Cada orçamento pertence a um usuário, mês de referência, categoria de Despesa e moeda. O contexto Pessoal ou Profissional é o contexto atual da categoria.
- Valores planejados são inteiros não negativos em unidades monetárias menores. Moedas diferentes nunca são somadas no mesmo comparativo.
- O realizado de lançamentos em conta considera somente despesas ativas e concluídas, com categoria, no mês da transação.
- Transferências não são despesas e ficam fora do orçamento. Pagamentos técnicos de fatura também são excluídos para que uma compra no cartão não seja contada duas vezes.
- O realizado de cartão é reconhecido pela competência de cada parcela. Parcelas de compras canceladas ou parcelas canceladas não participam do cálculo.
- Uma compra parcelada pode comprometer orçamentos de meses futuros; o pagamento da fatura não altera o realizado de consumo.
- Disponível é `planejado - realizado` e pode ser negativo. Percentual consumido é `realizado / planejado`; quando o planejado é zero, o percentual não é calculado.
- Consumo sem orçamento aparece no comparativo com planejado zero, deixando gastos não planejados visíveis.
- Copiar o mês anterior mantém contexto e a moeda preferencial, lê os valores persistidos do mês anterior e atualiza ou cria as células correspondentes no destino. A operação é idempotente.
- A interface usa exclusivamente a moeda preferencial do perfil e exibe valores consolidados sem casas decimais; categorias e subcategorias são ordenadas pelo total planejado em ordem decrescente.
- O cliente não exclui orçamentos fisicamente. Um valor planejado igual a zero representa uma categoria sem verba no mês.

## Dashboard financeiro — competência e caixa

- Todo indicador consolidado é exibido na moeda preferencial do perfil. Valores em outras moedas são convertidos com a taxa implícita da transferência cambial mais recente disponível em cada mês; valores atuais usam a taxa mais recente até a data corrente.
- Receita mensal considera apenas receitas ativas e realizadas na data do lançamento.
- Em competência, despesa mensal considera consumo ativo e realizado: despesas categorizadas em conta e parcelas de cartão reconhecidas na competência. O pagamento da fatura não é novo consumo.
- Em caixa, despesa mensal considera as saídas ativas e realizadas na data em que o dinheiro deixa a conta. A compra do cartão não entra novamente; entra qualquer transferência realizada para o cartão, com ou sem associação a uma fatura.
- Transferências entre contas próprias não compõem receita ou despesa em nenhum regime. A transferência para cartão é a exceção explícita do regime de caixa porque liquida uma obrigação externa já reconhecida em competência.
- Resultado mensal é `receitas realizadas - despesas de consumo`.
- Orçamento consumido compara todas as despesas por competência do mês com todo o valor planejado na mesma moeda. No regime de caixa ele não é calculado.
- Saldo por conta representa a posição atual, derivada do saldo inicial e de movimentações realizadas. Ele não é reconstruído para o encerramento do mês histórico selecionado.
- A evolução apresenta o mês selecionado e os cinco meses anteriores, preenchendo meses sem movimento com zero.
- Próximas recorrências exibem apenas modelos ativos, não encerrados e com próxima ocorrência a partir da data atual.
- O resumo de entradas e saídas em Recorrências considera, por padrão, todas as ocorrências ativas e faturas com vencimento nos próximos 30 dias; o filtro por mês troca esse horizonte pelo mês selecionado. Recorrências semanais podem contribuir com mais de uma ocorrência, enquanto vencimentos posteriores não entram no resumo.
- Faturas abertas, fechadas ou vencidas permanecem visíveis até o pagamento. Uma fatura aberta ou fechada cuja data de vencimento passou recebe estado visual Vencida.
- O dashboard é somente leitura; suas consultas respeitam RLS e são limitadas no servidor antes da renderização.

## Patrimônio líquido — Sprint 8

- Ativos manuais podem ser imóveis, veículos ou outros bens. Passivos manuais podem ser financiamentos, empréstimos ou outras dívidas.
- Itens patrimoniais são independentes de contas, lançamentos, transferências, cartões e investimentos. Cadastrar ou avaliar um item não altera saldo nem fluxo de caixa.
- Cada item pertence a um único usuário e possui nome, natureza, tipo, contexto, moeda, valor atual, data de avaliação, observações e estado.
- Valores são inteiros não negativos em unidades monetárias menores e limitados ao intervalo inteiro seguro do TypeScript.
- Patrimônio líquido é `ativos ativos - passivos ativos`, calculado separadamente para BRL, USD e EUR. Não existe conversão cambial implícita.
- A avaliação inicial é registrada automaticamente. Alterar valor ou data registra uma nova avaliação na mesma transação; corrigir a mesma data atualiza esse ponto sem criar duplicidade.
- Uma nova avaliação deve usar data igual ou posterior à avaliação atual e não pode estar no futuro.
- A moeda e a natureza Ativo/Passivo não mudam depois do cadastro, preservando o significado do histórico. O subtipo pode mudar somente dentro da mesma natureza.
- Arquivar um item é uma operação lógica e o remove do resumo sem apagar seu cadastro ou histórico. Reativar volta a considerá-lo nos cálculos.
- O histórico é somente leitura para o cliente. A interface não oferece exclusão física de itens nem avaliações.
- Todos os acessos passam por serviços de servidor, filtros explícitos de proprietário e RLS no PostgreSQL.

## Investimentos — Sprint 9

- Classes aceitas: renda fixa, ação, fundo, ETF, fundo imobiliário, previdência e criptomoeda.
- Posições são atualizadas manualmente; cotações e integrações bancárias não fazem parte do módulo.
- Dinheiro usa unidades mínimas inteiras; quantidade usa decimal exato com até 12 casas e nunca é calculada com ponto flutuante.
- Moeda é imutável após o cadastro e posições arquivadas não compõem o patrimônio.
- Aportes, resgates e rendas são históricos independentes da fotografia atual.
- A diferença sobre o custo usa somente custo acumulado e valor atual informados.
- O resultado total só é calculado quando o usuário declara que todos os fluxos desde o início foram registrados.
- Nenhuma taxa de rentabilidade, anualização ou valorização é inventada quando o histórico não sustenta o cálculo.
- O patrimônio soma o valor atual das posições ativas como ativos, sempre por usuário e moeda.
- A composição da carteira é calculada por moeda, família e tipo de investimento; posições arquivadas ficam fora de todos os percentuais. Cada subtotal consolida valor atual, custo, resultado e taxas de retorno a partir do histórico conjunto das posições, sem somar percentuais individuais.
- A fotografia inicial não pode ser excluída. Excluir a fotografia mais recente restaura a posição anterior, exceto quando fluxos posteriores tornariam a reversão inconsistente.

## Importação CSV e OFX — Sprint 10

- Upload nunca cria lançamentos diretamente. O fluxo obrigatório é leitura, normalização, prévia, associação, correção e confirmação explícita.
- CSV usa autodetecção por cabeçalho como padrão, com presets versionados de Bradesco e Nubank. Configuração manual de separador, cabeçalho, linhas ignoradas, colunas, data, decimal e sinal permanece disponível.
- Linhas CSV detectadas automaticamente com valor zero são descartadas porque não representam movimentação.
- OFX exige blocos estruturados `STMTTRN`; data, valor, identificador, nome e memorando são normalizados quando disponíveis.
- O valor com sinal no staging define a natureza: positivo é Receita e negativo é Despesa. O lançamento final mantém valor positivo inteiro e usa o tipo para definir o efeito financeiro.
- Conta e categoria devem estar ativas, pertencer ao usuário e ter natureza compatível com a linha.
- A assinatura SHA-256 usa usuário, conta, data, valor com sinal e descrição normalizada. Ela não substitui as validações de propriedade ou RLS.
- Duplicidades são detectadas no histórico, em jobs já confirmados e dentro do próprio arquivo. Uma linha duplicada nasce desmarcada e precisa ser corrigida para mudar sua assinatura.
- Uma linha ignorada recebe o estado `ignored`, mantém esse estado quando outras linhas são alteradas, não bloqueia a prontidão do job e é excluída da confirmação. É permitido ignorar várias linhas no mesmo job. Ao reincluir, todas as validações e verificações de duplicidade são executadas novamente.
- A confirmação insere somente linhas válidas e selecionadas, sempre como lançamentos realizados. Linhas ignoradas são desconsideradas, e qualquer falha nas linhas selecionadas reverte todos os lançamentos daquele job.
- O arquivo original é descartado imediatamente após a leitura em memória. Conteúdo financeiro não pode ser enviado a logs.
- Staging é apagado ao confirmar ou cancelar. O job preserva apenas metadados e contadores de auditoria.
- O usuário pode limpar definitivamente os metadados dos próprios jobs cancelados. A operação nunca alcança jobs em revisão, prontos, concluídos ou pertencentes a outro usuário.
- CSV, OFX, QIF e PDF são limitados a 5 MB e 5.000 movimentações por job.

## Importação QIF

- QIF usa o mesmo staging, revisão e confirmação transacional dos demais formatos.
- Categorias do arquivo são sugestões editáveis e nunca bypassam a validação de natureza e propriedade.
- Referências `[Conta]` representam transferências e exigem uma conta diferente, ativa, do mesmo usuário e moeda.
- Transferência QIF negativa sai da conta representada pelo arquivo; positiva entra nela.
- A assinatura de transferência ordena as duas contas e impede duplicidade ao importar o extrato do outro lado.
- Lançamentos divididos não são achatados: ficam bloqueados como não suportados.
- O arquivo original é decodificado em UTF-8 ou Windows-1252, processado em memória e descartado.

## Seleção pesquisável e classificação de transferências

- Categorias e subcategorias são apresentadas em ordem alfabética pelo nome mais específico, com o caminho completo e o contexto Pessoal ou Profissional visíveis.
- A busca de categorias ignora diferenças entre maiúsculas, minúsculas e acentos e procura tanto no nome principal quanto na subcategoria.
- No lançamento por conta e na revisão de importação, contas ativas e cartões de crédito ativos da mesma moeda podem aparecer no seletor como destinos de transferência. A escolha cria ou reclassifica uma transferência canônica e nunca grava uma categoria fictícia.
- Uma linha em staging pode ser corrigida de lançamento para transferência ou de transferência para lançamento. A troca limpa a referência incompatível, revalida proprietário, moeda e natureza e atualiza o job na mesma transação SQL.
- A transferência livre para cartão representa pagamento, não exige associação a uma fatura e aceita valor parcial ou integral. Ela usa somente a conta bancária como origem e o cartão como destino técnico.
- Na importação, somente uma linha negativa pode ser classificada como pagamento de cartão. A confirmação cria a transferência e sua assinatura na mesma transação SQL; falha em qualquer linha desfaz o job inteiro.
- Na importação destinada a cartão, cada compra aceita diretamente o identificador de uma categoria ativa de despesa; o seletor não adiciona o prefixo usado pelo classificador misto de contas e transferências.
- O pagamento integral associado a uma fatura continua disponível no detalhe da fatura. Em ambos os fluxos, o pagamento entra no regime de caixa e não cria uma segunda despesa de consumo na competência.

## Importação assistida por PDF — Sprint 11

- PDF segue obrigatoriamente o mesmo fluxo de staging, correção e confirmação explícita usado por CSV e OFX. A extração nunca cria lançamentos diretamente.
- Somente PDFs com texto pesquisável e layout reconhecido por um adaptador versionado são aceitos. Arquivos protegidos, digitalizados, inválidos ou incompatíveis recebem mensagem amigável.
- Cada adaptador declara banco, tipo de documento e versão de layout. Um banco só pode ser anunciado como suportado quando houver fixture anônima representativa e teste de regressão correspondente.
- A descrição original extraída, as páginas de origem e o nível de confiança permanecem no staging para auditoria e revisão humana.
- Confiança é evidência de extração, não autorização financeira. Nenhuma linha é realizada automaticamente por causa da confiança.
- Os bytes originais são processados somente em memória e descartados antes da persistência do job; confirmar ou cancelar também remove todo o staging.
- Bradesco e Nubank são suportados somente nos layouts versionados cobertos por fixtures anônimas. A posição das colunas define crédito e débito no Bradesco; o bloco de entradas ou saídas define o sinal no Nubank.
- O extrato de conta corrente do Itaú usa as colunas posicionadas de data, lançamento, descrição e valor; a coluna de saldo e as linhas sem lançamento não geram movimentações. Descrições quebradas em linhas adjacentes são reunidas para revisão.
- A fatura de cartão do Itaú importa somente as compras da seção de compras e saques, nunca pagamentos, totais ou créditos. Como as linhas de compra exibem apenas dia e mês, o ano é inferido pelo vencimento da fatura, inclusive na virada do ano; todas as linhas continuam sujeitas à revisão explícita antes da confirmação.
- Totais, saldos e valores zero não são tratados como movimentações.
- OCR, PDFs protegidos por senha, tabelas baseadas apenas em imagem e treinamento automático de layouts estão fora do escopo.

## Regras financeiras futuras

Cashback, milhas, cartões adicionais, juros rotativos, parcelamento de fatura, antecipação, cotações automáticas e avaliações automáticas de mercado serão definidos em sprints posteriores.

## Central por conta, grupos de categorias e investimentos detalhados

- A central de Contas é a entrada principal para movimentações. Cada conta possui extrato próprio com receitas, despesas e os dois lados das transferências que a envolvem.
- O histórico global permanece acessível por URL para compatibilidade, mas não é a navegação operacional principal.
- Transferência é criada no mesmo fluxo visual de entrada da conta, continua sem categoria e preserva criação, edição e inativação atômicas.
- A classificação possui três níveis: grupo de relatório, categoria e subcategoria opcional. Uma subcategoria pertence à mesma natureza, contexto, proprietário e grupo da categoria principal.
- Grupos e categorias sugeridos no cadastro são editáveis pelo proprietário. Alterar natureza ou contexto de um grupo em uso é bloqueado para não reinterpretar históricos.
- Contas de investimento registram caixa, aportes e resgates; posições de investimento continuam separadas para evitar dupla contagem.
- Posições distinguem produto operacional: Tesouro, CDB, LCI/LCA, debênture, outras rendas fixas, ações, FIIs, ETFs, fundos, previdência e criptoativos.
- Financiamentos e empréstimos continuam passivos patrimoniais, apenas apresentados na central de Investimentos; cartões de crédito não integram essa aba.

## Importação de financiamentos

- O extrato de financiamento é processado somente no servidor e o PDF original é descartado depois da extração em memória.
- Nenhum passivo é criado antes da revisão e confirmação explícita do usuário.
- A confirmação cria atomicamente um passivo patrimonial, um contrato, seu cronograma e as amortizações extraordinárias. Qualquer falha reverte toda a operação.
- O cadastro histórico manual oferece a mesma atomicidade sem depender do PDF: recebe resumo do contrato e uma tabela de parcelas com amortização/principal, juros, correção, taxas, saldo, situação e pagamento. SAC e PRICE são registrados como sistemas de amortização, não como tipos de investimento.
- O contrato e o passivo usam vínculo um-para-um; o patrimônio considera apenas o passivo para impedir dupla contagem.
- Valores monetários são inteiros em unidades menores. Taxas e fatores usam decimal exato no banco e texto decimal no domínio.
- Valor pago, principal, juros e encargos consideram apenas parcelas marcadas como pagas no documento. Amortizações extraordinárias são somadas separadamente por recursos próprios e FGTS.
- As páginas de origem são preservadas nos registros estruturados, mas dados cadastrais do cliente não são persistidos.
- Apenas layouts cobertos por adaptador versionado e fixture anônima podem ser anunciados como suportados. OCR e PDFs protegidos ou digitalizados não são inferidos.

## Consolidação patrimonial executiva

- A visão executiva de patrimônio mantém uma seção independente para cada moeda.
- Saldos positivos de contas transacionais, investimentos ativos e bens manuais compõem os ativos.
- Saldos negativos de contas, faturas não pagas, financiamentos, empréstimos e outras dívidas compõem os passivos.
- A coluna agregada `assets_minor` da view patrimonial não é somada novamente: a interface usa explicitamente ativos manuais e investimentos para impedir dupla contagem.
- Cartões aparecem pelo valor pendente das faturas, nunca pelo limite de crédito.
- O simulador de poupança é educativo, não persiste dados e usa capitalização mensal com aritmética inteira em unidades monetárias menores.
- A taxa anual nominal é convertida para pontos-base. Impostos, inflação, custos e variações reais não são inferidos.

## Operação de investimentos, relatórios e orçamento anual

- Ao registrar aporte, resgate ou renda diretamente no histórico da posição, o usuário pode optar por criar um lançamento na conta de investimento compatível (mesma moeda e contexto). Nesse caso, a operação existente `create_investment_account_entry` cria o lançamento e o vínculo à posição atomicamente. Sem conta selecionada, o registro permanece apenas no histórico da posição; receitas bancárias já existentes seguem vinculáveis sem segunda entrada.

- Uma aplicação ou aporte cria uma saída realizada somente em uma conta ativa do tipo Investimento e um aporte vinculado à posição escolhida, na mesma moeda, contexto e proprietário. No primeiro aporte, a posição pode ser criada na mesma operação, usando o valor aplicado como custo e valor inicial sem ganho presumido.
- Uma liquidação ou resgate cria uma entrada na conta e um resgate vinculado. É movimento de capital, não renda econômica, e por isso não compõe receitas dos relatórios.
- Juros sobre capital, dividendos, bonificações em dinheiro e outros rendimentos criam entrada na conta e renda vinculada à posição. Somente esses eventos compõem a receita econômica de investimentos.
  - Dividendos, juros sobre capital, bonificações em dinheiro e outros rendimentos podem ser registrados com data futura em qualquer posição ativa vinculada a uma conta de investimento compatível. O lançamento nasce como previsto, em centavos inteiros, aparece no extrato e no saldo projetado e pode ser editado ou excluído antes da confirmação. Não altera principal, posição, resultado realizado, benchmarking nem relatórios de receitas antes de ser confirmado e chegar sua data. A confirmação no extrato promove o lançamento a realizado sem duplicar receita. Aportes, resgates e movimentos sem conta vinculada continuam limitados ao presente e ao passado.
- O vínculo entre extrato e histórico da posição é criado atomicamente. Aportes aumentam valor, custo e quantidade; resgates reduzem o valor, o custo proporcional e a quantidade informada; rendas não alteram o principal. A regra usa centavos inteiros e não inventa rentabilidade.
- Posições anteriores ao histórico transacional podem continuar sendo cadastradas diretamente, com indicação de histórico incompleto.
- Uma transferência realizada que entra em conta de Investimento pode financiar uma aplicação de igual valor; o vínculo cria a saída de aplicação e preserva a entrada original. Uma transferência que sai da conta pode ser ligada a uma liquidação ou renda, criando a entrada correspondente. Os movimentos opostos deixam o saldo da conta representando caixa livre, enquanto a posição representa o principal investido.
- Cada lado de uma transferência só pode financiar ou liquidar uma posição uma vez. Depois do vínculo, os campos financeiros da transferência ficam imutáveis para não divergir do movimento da posição.
- Movimentos de investimento podem ser excluídos pelo proprietário; a exclusão reverte exatamente seu efeito na posição e preserva a transferência original. Posições também podem ser excluídas com todo seu histórico. Transferências sem vínculo podem ser excluídas definitivamente.
- Avaliações patrimoniais podem ser excluídas; se a mais recente for removida, o item retorna à avaliação anterior. O item patrimonial completo também pode ser excluído, exceto quando administrado por um financiamento importado.
- O relatório de competência reconhece a primeira parcela do cartão no mês da compra e as demais nos meses seguintes, independentemente do fechamento ou vencimento da fatura. Estornos e cashback entram no mês do respectivo lançamento. O relatório de caixa continua reconhecendo o pagamento na data em que ocorre; transferências entre contas e movimentos de capital de investimentos não compõem o resultado.
- No relatório mensal de cartões, o detalhamento da competência soma as mesmas parcelas do gráfico; o detalhamento de caixa soma pagamentos efetivos. Compras da fatura paga aparecem como referência, sem serem somadas novamente ao valor em caixa, pois pagamentos parciais e ajustes podem produzir diferenças.
- A alocação de ativos exibe a quantidade de ações e cotas de fundos imobiliários ao lado do ativo e no resumo exportado; os percentuais continuam calculados exclusivamente sobre o valor atual, não sobre a quantidade.
- O relatório de caixa reconhece despesas previstas ou realizadas na data da saída, incluindo pagamentos previstos e efetivos de cartões, mas exclui transferências entre contas e movimentos patrimoniais de investimentos.
- Orçamentos aceitam categorias ativas de receita e despesa. O realizado de receitas considera entradas categorizadas ativas e concluídas; o realizado de despesas mantém a regra de consumo por competência.
- As grades mensal e anual começam pelas receitas, consolidam os valores na categoria principal e usam o mesmo controle de abertura em todas as categorias. Quando não há subcategorias, o valor direto é editado na linha `Sem subcategoria`. A grade anual apenas edita os doze orçamentos mensais em conjunto, não cria uma nova unidade de consolidação e nunca soma moedas ou contextos diferentes.
- Os tipos de relatórios e Favoritos ficam no menu lateral, agrupados por Receitas e despesas, Ativos e passivos e Patrimônio. O conteúdo do relatório usa a largura principal; os filtros permitem ajustar período, moedas de origem, contexto e regime quando aplicável.
- O eixo vertical do gráfico de Receitas x despesas usa marcas inteiras e arredondadas para cima, sem cortar a maior coluna. Os valores financeiros continuam em centavos inteiros.
- O total da lista de assinaturas ou recorrências soma apenas os valores atualmente exibidos, separadamente por moeda. Não converte moedas nem normaliza frequências distintas; a interface informa essa limitação.
- A moeda de saída dos relatórios é sempre a preferencial do perfil. O usuário escolhe por caixas de seleção quais moedas de origem entram na análise. Cada linha é convertida pela taxa implícita da transferência cambial concluída mais recente até o mês analisado; na ausência de taxa anterior, usa-se a primeira posterior disponível. Uma ponte por outra moeda suportada é aceita. Valores sem rota de conversão ficam fora do total e geram aviso explícito.
- Receitas x despesas detalha grupos, categorias e subcategorias por mês; categorias removidas continuam identificadas como históricas, sem reclassificação implícita.
- Receitas x despesas aceita períodos predefinidos e personalizados, exibe valores inteiros no formato local e permite abrir o extrato dos lançamentos subjacentes a cada célula e total, inclusive cartão e rendas de investimentos. O detalhamento preserva o regime, a seção e os filtros de origem e apresenta cada moeda de origem separadamente; seus subtotais nativos podem diferir do consolidado convertido.
- Na página geral de Lançamentos, filtrar por uma categoria principal inclui suas subcategorias, e os filtros podem ser recolhidos para manter o extrato compacto.
- No simulador IRPF, o resultado líquido é exibido como restituição positiva quando o IR pago supera o estimado, ou imposto a pagar negativo no caso inverso.
- O check-in permite expandir cada etapa para identificar as pendências e abrir sua conta, lançamento ou área de revisão.
- O orçamento mensal planeja receitas e despesas somente no grupo/categoria principal. Valores planejados antigos em subcategorias são somados ao grupo na edição e zerados nas subcategorias ao salvar; o total em centavos é preservado. Cada grupo pode ser aberto para consultar o realizado de suas subcategorias, sem metas individuais.
- A despesa planejada pode ser digitada em valor ou percentual inteiro da receita planejada; quando não há receita planejada, a receita realizada serve de base. Percentuais são convertidos com arredondamento em centavos inteiros. O orçamento versus realizado aparece lado a lado e mantém duas casas decimais e separadores brasileiros.
- A grade anual também edita apenas a categoria principal. Ao salvar, valores antigos de subcategorias são consolidados no grupo em cada mês, sem alterar o total planejado anual.
- No relatório de caixa, pagamentos vinculados a faturas são classificados em `Pagamentos de cartões` mesmo quando o lançamento antigo possui categoria preenchida. O extrato detalhado usa a mesma chave do consolidado. Em competência, o pagamento técnico não substitui nem duplica as parcelas de compra.
- O calendário de recorrências mostra datas futuras em branco e usa marcadores verdes para entradas e vermelhos para saídas. Faturas abertas, fechadas ou vencidas aparecem na data do vencimento como previsão; a data de fechamento é informada no item. Ao fechar uma fatura a partir da data de fechamento, o pagamento pendente é criado na conta vinculada ao cartão e confirmado depois pelo fluxo de pagamento existente, sem lançar consumo novamente.
- A Central de Qualidade conta como sem categoria apenas lançamentos manuais ativos. Movimentos técnicos de investimento e pagamentos de fatura não precisam de categoria e não são apresentados como pendências; o atalho abre o filtro exato desses lançamentos manuais.
- Uma ocorrência gerada por recorrência pode ter descrição, valor, data e observações próprios. A edição mantém a data original de agendamento como chave da recorrência, não muda a regra nem previsões posteriores e atualiza o extrato e os saldos na mesma operação. Lançamentos vinculados a investimentos não usam essa edição isolada.
- Alterar a data de um pagamento automático de fatura atualiza, na mesma transação, o lançamento na conta e o registro de pagamento da fatura. Se a origem do pagamento não existir, a alteração é rejeitada para não criar datas divergentes.
- Aportes, resgates e rendas podem ser editados no histórico da posição. A alteração reverte o efeito anterior, atualiza a origem bancária quando houver e aplica o novo efeito em uma transação atômica; um resgate que deixaria a posição negativa é rejeitado. Transferências vinculadas são editadas pela própria transferência, recalculando as duas contas e todas as posições associadas na mesma operação. Não se troca a conta nem o status realizado de uma transferência enquanto houver vínculo; datas futuras também são rejeitadas.
- A evolução patrimonial recompõe, por mês, saldos de contas, avaliações patrimoniais, fotografias de investimentos e faturas de cartão ainda não pagas naquela data, tudo na moeda preferencial do perfil. Meses futuros seguem a projeção das contas e incluem movimentos ativos datados de hoje em diante.
- Uma subcategoria de despesa pode ser marcada pelo usuário como fixa. O relatório de despesas fixas considera somente lançamentos reais dessas subcategorias, segundo o regime selecionado; a marcação não cria lançamento nem recorrência.
- As matrizes consolidam categoria principal e usam o mesmo botão de abertura para categorias com ou sem subcategorias; valores diretos aparecem como `Sem subcategoria`. Os valores permanecem em centavos inteiros, são exibidos sem repetir o símbolo monetário e categorias e subcategorias são ordenadas pelo acumulado em ordem decrescente dentro de cada seção.
- Comparativos exibem o segundo período menos o primeiro; a variação percentual fica vazia quando o primeiro período é zero.
- Performance de ativos inicia pelo custo acumulado e apresenta rendimentos, valor atual, realizado, resultado da posição, resultado com rendimentos, resultado total e taxas total, mensal e anual. A visão de ativos considera somente posições ativas; a visão geral inclui liquidadas. Com histórico completo, o resultado total é `valor atual + resgates + rendimentos - aportes`, o lucro ou perda realizado compara resgates com o custo baixado, e a taxa anual é calculada pelos fluxos datados; a taxa mensal é a equivalente efetiva. Com histórico parcial, resultado total e retorno usam `valor atual - custo acumulado`, ficam identificados por `*` e as taxas mensal e anual permanecem vazias.
- Na página de posições, “mês anterior” é o último mês-calendário concluído: compara a fotografia anterior ao começo do mês com a última fotografia registrada nele e neutraliza aportes, resgates e rendas do período. Sem as duas fotografias, a taxa não é exibida.
- A visão principal da carteira exibe apenas posições ativas. Posições arquivadas ficam em uma lista própria, acessível pelo botão superior, e não participam dos totais nem da participação percentual por classe.
- Cotações de ações e fundos imobiliários são atualizadas em uma grade própria. O valor atual é sempre recalculado como quantidade multiplicada pelo valor unitário informado, com arredondamento para centavos inteiros, e a atualização cria a fotografia da posição na data corrente.
- A grade principal das posições usa um único cabeçalho matricial, ordena as classes pelo valor atual decrescente e mantém cada classe em um bloco visual independente. Detalhes unitários de ações e FIIs ficam na atualização da posição e na seção Cotações, não na listagem principal.
- Assinaturas de cartão não possuem quantidade fixa de parcelas. A primeira cobrança integra sua fatura real e as cinco competências seguintes são apresentadas como projeção; compras parceladas aparecem somente até a última parcela cadastrada. Cancelar uma compra é apresentado como exclusão e só é permitido enquanto suas faturas podem ser recalculadas com segurança.
- A lista principal de Recorrências apresenta regras automáticas de receitas e despesas. Uma seção separada reúne assinaturas das contas e dos cartões para revisão de custos; parcelas futuras continuam na central de cartões.
- O patrimônio apura cartões pela soma pendente das faturas não pagas de cada cartão ativo, sem considerar limite disponível nem cobranças apenas projetadas.
- A lista de faturas exibe todos os meses entre a primeira fatura registrada (ou o mês atual) e o mês seguinte, mesmo quando não há lançamentos. Meses ainda sem registro aparecem zerados e podem ser abertos sem alterar movimentações. Uma fatura zerada encerrada automaticamente como paga pode ser reaberta somente se não houver valor, pagamento ou vínculo de pagamento registrado; faturas efetivamente pagas permanecem protegidas.
- Contas e cartões podem ter um logo opcional informado no cadastro/edição por endereço HTTPS. Sem logo, a interface usa as iniciais da instituição. A imagem é carregada sem enviar a página como referência; o banco rejeita endereços não HTTPS.

## Posições datadas e simulação de IRPF

- O relatório do financiamento soma parcelas pagas, independentemente de vínculo bancário, e amortizações extraordinárias avulsas. Separa principal ordinário, extra por origem, juros, seguros, taxas e mora. Uma diferença entre valor pago e composição cadastrada aparece separadamente, inclusive quando negativa; não é inferida como juros ou taxa. A simulação compara prazo, prestação e juros com o mesmo aporte único e não entra no relatório.
- A composição anual usa a data efetiva de pagamento das parcelas e a data do evento para amortizações avulsas. Parcela paga sem data fica em grupo próprio; vencimento não substitui pagamento. Os grupos recompõem o histórico completo.
- No comparativo, reduzir prazo gera apenas economia de juros, sem aplicação após a quitação. Reduzir prestação permite investir, a cada vencimento, somente a diferença positiva entre a prestação daquele mês no cenário de prazo e no de prestação (sem encargos e com o mesmo extra inicial). Se a diferença não for positiva ou o prazo reduzido já tiver terminado, o aporte é zero. O saldo acumulado continua rendendo até a última prestação do cenário de prestação reduzida. A taxa líquida mensal informada (0 a 100%, duas casas; padrão ilustrativo 1%) incide sobre o saldo anterior, com arredondamento em centavos antes do aporte de fim de mês. Aportes são recursos próprios, não lucro; o saldo final não é comparado diretamente aos juros evitados para indicar um vencedor.

- Um financiamento SAC/PRICE pode reprojetar só parcelas com vencimento posterior à data-base do saldo. A prévia usa o saldo e a taxa informados, mantém o histórico anterior e os vínculos existentes, preserva taxas futuras e exige confirmação antes de gravar. Parcelas futuras pagas ou vinculadas bloqueiam a reprojeção para não sobrescrever histórico.
- O fluxo do financiamento pode ser exportado como base Excel e reimportado para ajustes de vencimento, principal, juros, taxas, amortização extra, saldo e situação de pagamento. A importação é local ao formulário e mostra uma prévia: identifica parcelas por ID ou número, mantém integralmente parcelas já pagas ou vinculadas na aplicação, incorpora pagamentos informados no Excel em parcelas ainda editáveis e retira parcelas sem pagamento/vínculo ausentes da planilha. A prévia informa quantas foram alteradas, adicionadas, retiradas ou preservadas; nada é persistido antes de aplicar a prévia e salvar o contrato. Valores são convertidos em centavos inteiros; datas Excel e datas legadas em texto são aceitas, mas fórmulas e datas inválidas são rejeitadas.
- A amortização manual em financiamento em andamento começa em uma parcela escolhida. Valor isolado reduz prestações futuras; quantidade isolada antecipa principal e reduz prazo; ambos combinam as regras. Parcelas seguintes pagas, vinculadas ou já amortizadas bloqueiam a reprojeção automática para evitar perda de histórico.
- O simulador do contrato usa o saldo com sua data-base, a taxa nominal, a próxima parcela cadastrada (principal, juros e total) e a quantidade de parcelas ainda futuras. Aplica uma única amortização extra após essa parcela: reduzir prazo mantém a prestação/amortização projetada e antecipa a quitação; reduzir prestação recalcula as parcelas seguintes no prazo restante. O comparativo não edita nem grava um novo fluxo. Juros futuros são estimados sem correção monetária, seguros, tarifas ou particularidades do banco; amortização acima do saldo após a próxima parcela é rejeitada.

- A data inicial da posição identifica o começo do acompanhamento; `position_date` é a data da última avaliação. Para dados existentes, a data inicial é a fotografia mais antiga registrada. Nenhum mês sem fotografia é preenchido automaticamente na carteira. A comparação exata do mês anterior na página de posições exige uma fotografia anterior ao mês e outra durante o mês.
- O benchmarking usa as fotografias nas datas reais de atualização, sem exigir avaliação em 31 de cada mês. Quando não há fotografia exata no fechamento, estima o valor entre duas avaliações em centavos inteiros, considerando os aportes e resgates conhecidos; após a última avaliação, mantém o valor ajustado pelos fluxos sem supor rendimento. O gráfico identifica explicitamente os meses estimados, não grava essas estimativas como fotografias e não inventa um valor anterior à primeira atualização.
- Previdência dedutível exige confirmação explícita no cadastro da posição ou da conta de investimento. VGBL não deve ser marcado. Transferências realizadas para contas marcadas e aportes realizados a posições marcadas entram no simulador, sem duplicar transferências já vinculadas.
- O simulador de IRPF 2026 considera somente lançamentos ativos, concluídos e em BRL, classificados em Salário, Férias, INSS, Plano de Saúde, reembolso de plano de saúde e IR. Reembolsos reduzem a dedução médica. Outras categorias, inclusive 13º salário, ficam fora. Receitas precisam representar o valor bruto para que a estimativa faça sentido.
- O regime completo soma INSS e plano de saúde registrados e limita a previdência dedutível a 12% dos rendimentos considerados. O simplificado substitui as deduções por 20%, até R$ 17.640,00. Ambos usam a tabela anual e a redução anual de 2026; o IR pago é crédito após o imposto estimado, não uma dedução da base. Valores futuros ausentes, dependentes, despesas não cadastradas e regimes especiais não são inferidos. O resultado é uma simulação parcial, não uma declaração de imposto.
- Na grade transposta do IRPF, itens são linhas e meses são colunas. Meses anteriores ao atual exibem apenas realizado e não podem ser alterados. Do mês atual ao dezembro de 2026, cada estimativa preenchida substitui o total mensal da categoria apenas na simulação; campo vazio volta a usar o realizado e zero explícito é uma estimativa de zero. As estimativas pertencem ao usuário e nunca criam nem modificam lançamentos.

- A conclusão da simulação indica qual estratégia tem maior benefício nominal estimado e a diferença em centavos. O benefício de reduzir prazo é a economia de juros em relação ao fluxo sem extra; o de reduzir prestação é a sua própria economia de juros mais os rendimentos líquidos do reinvestimento. Não se soma o principal investido. Benefícios iguais são exibidos como empate.
- A conciliação de financiamentos é opcional por parcela. Um débito realizado da mesma moeda só pode ser usado uma vez; confirmar grava a data do extrato e o valor do débito mais a parte da amortização extra paga com FGTS. Valor diferente exige aceite expresso de quitação. O histórico sem vínculo, o saldo-base e o extrato não são modificados. A simulação compara os três cenários sem salvar.

## Previsões e correções por pagamento — novembro/2026

- Vínculo de financiamento com correção exige prévia e confirmação explícita. A prestação passa a ser o débito vinculado mais FGTS extra menos amortização extra; o extra e o FGTS não compõem a taxa de variação. Uma base zerada ou pagamento insuficiente é rejeitado.
- Parcelas já vinculadas podem ter a prestação corrigida pelo mesmo lançamento, após confirmação. A operação nunca substitui o vínculo por outro débito e não reajusta novamente quando a prestação já coincide com o pagamento.
- A razão nova prestação/prestação anterior corrige, em centavos e arredondando meio centavo para cima, somente prestações posteriores em número e vencimento, ainda previstas e sem vínculo. Parcelas pagas e antigas ficam intactas. A operação é atômica, verifica a versão do contrato e o lançamento e mantém auditoria de antes/depois com RLS.
- O saldo devedor, principal, juros, seguros e taxas informados pelo banco não são inferidos pela diferença do débito. A composição de pagamentos apresenta essa diferença separadamente; a revisão manual permanece disponível.
- Transferências futuras e recorrentes para contas de investimento/previdência podem ser iniciadas pelo formulário de investimentos. Geram saída/entrada previstas, sem registrar rentabilidade ou aplicação efetiva em uma posição. Depois da realização, o vínculo com a posição continua disponível no extrato.
- O simulador IRPF informa o limite elegível, espaço restante, contribuição adicional mínima para atingir o benefício máximo dentro do limite e economia de imposto nas deduções legais. O teto é 12% dos rendimentos tributáveis considerados, truncado em centavos. Se o imposto já for zero, não sugere aporte adicional. A estimativa depende de elegibilidade, contribuições à previdência oficial quando exigidas, dados do ano e projeções; VGBL não entra. Não significa recomendação de investimento ou restituição garantida.
- O infográfico do Início agrega exatamente as linhas do relatório receitas/despesas, no mês e regime selecionados, por categoria, sem dupla contagem de subcategorias. Resultado = receitas menos despesas, inclusive quando negativo. Faltas de câmbio e falhas de carregamento são sinalizadas, sem inventar valores. Check-in e seu histórico permanecem disponíveis.
- Cada barra da cascata mostra a participação da etapa em relação à receita total inicial (receitas = 100%; despesas e resultado podem superar 100% ou ser negativos). Sem receita positiva no período, o percentual não é calculado; os valores em reais continuam visíveis.
- Início e relatórios de receitas/despesas incluem todos os lançamentos ativos dos extratos no mês de sua data, inclusive pendentes, não reconciliados e futuros. O detalhamento usa exatamente o mesmo conjunto; competência continua atribuindo compras do cartão ao mês da parcela, enquanto caixa atribui o pagamento previsto ou efetivo à data da saída. Movimentos patrimoniais de investimentos não viram receita ou despesa; rendas previstas de investimentos entram na projeção de receitas, mas não em retorno realizado da carteira.
- Somente a primeira fatura ainda não paga e com valor positivo de cada cartão cria ou atualiza uma saída prevista na conta pagadora, com data de vencimento. Faturas posteriores não poluem o extrato; a próxima passa a ser prevista quando a atual é paga (inclusive por conciliação), não apenas fechada. A conta sugerida é a do último pagamento ativo do mesmo cartão, ou a conta vinculada se não houver histórico; uma escolha manual para a fatura prevalece nos próximos recálculos e no fechamento. Alterações nas compras e créditos da fatura elegível atualizam o valor da mesma previsão; fatura zerada desativa a previsão. Ao pagar ou reconciliar, a previsão existente é promovida, sem duplicar a saída.
- A grade mensal do IRPF exibe os doze meses e o total em uma tabela compacta na largura usual de desktop; telas estreitas mantêm rolagem para preservar a legibilidade e a edição dos valores.

# Identificação visual de contas e cartões

- Cada conta e cartão pode ter uma sigla de até três letras ou números, normalizada em maiúsculas. Sem sigla, a interface mostra a primeira letra do nome da conta ou do emissor do cartão.
- A sigla é apenas apresentação: não altera saldos, transações ou identificação bancária.
- O Início sempre mostra o mês vigente no fuso de São Paulo; nele, a alternância entre competência e caixa não muda o período. A seleção de outros meses permanece nos relatórios.

## Flexibilidade de cartões e contas de investimento — dezembro/2026

- Uma compra não recorrente pode ser movida para a fatura seguinte sem alterar a data real da compra. Todas as suas parcelas avançam um ciclo; o valor de cada uma permanece igual. Nenhuma parcela paga pode ser movida. Os totais das faturas de origem e destino e a previsão do pagamento são recalculados na mesma transação.
- Uma fatura fechada ou vencida pode ser reaberta enquanto não houver pagamento confirmado. O fechamento manual pode ocorrer antes da data programada e deve ser explícito. Excluir compras em faturas fechadas, mas não pagas, recalcula seus totais; compras com qualquer parcela paga não podem ser excluídas.
- Depois do pagamento, os valores, as datas, as parcelas e a fatura de uma compra são imutáveis. Categoria, descrição e observações ainda podem ser corrigidas, sem alterar a fatura paga, o lançamento bancário ou o histórico financeiro.
- A calculadora do campo de valor opera em centavos inteiros, respeita multiplicação e divisão antes de soma e subtração, e arredonda resultados a centavos. Aplicar o resultado recalcula a proposta de parcelas, mas não salva a compra automaticamente.
- Movimentos de posição de investimento podem ser registrados diretamente em conta corrente ou poupança ativa da mesma moeda e contexto, além de contas de investimento. Um aporte saído da conta corrente já cria o fluxo da posição e a saída bancária, sem conta de trânsito artificial.
- No relatório de financiamento, a composição anual considera a data do pagamento e separa amortização, juros contratuais e outros (seguros, taxas, encargos e diferença de composição). O gráfico não altera o fluxo nem a conciliação do contrato.
