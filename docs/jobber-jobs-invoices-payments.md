# Jobber: Jobs, Invoices e Payments (engenharia reversa)

Fonte: conta Jobber da Moving London observada em 14 out 2026 (páginas, DOM e respostas da API GraphQL interna, só leitura) e a ajuda pública do Jobber. Este ficheiro descreve o que o Jobber faz e como o Job To Go o reproduz.

## Jobs

**Lista** (`/jobs`): cartões Overview (Ending within 30 days, Late, Requires Invoicing, Action Required, Unscheduled), Recent visits (30 dias até hoje: nº de visitas e £) e Visits scheduled (próximos 30 dias). Tabela Client · Job number + título · Property · Schedule · Status · Total, ordenável, filtro Status e Job Type, pesquisa.

**Estados** (API `jobStatus`, contagens em `jobsMetadata.statusCounts`): `late`, `today`, `upcoming`, `unscheduled`, `action_required` (= `onHold`), `requires_invoicing`, `expiringWithin30Days`, `active`, `archived`. São derivados das visitas e das invoices, não guardados.

**Detalhe**: caixa do cliente (Property address, telefone, e-mail) e tabela de detalhes (Job #, Job type, Started on, Ends on, Billing frequency "Upon job completion", Automatic payments, Salesperson, From Quote, From Request, Booking confirmation). Depois Product / Service com Subtotal, Total, Required deposit, Deposit collected e Outstanding deposit. Seguem Labor (timesheets), Expenses, Scheduled visits (data/hora, título + instruções, estado Completed/Overdue, atribuído, checkbox de concluir), Billing (invoices do job; linha "Create · Upcoming" enquanto não há invoice) e Notes.

**More**: Close Job, Create Similar Job, Send Job Follow-up Email, Resend Booking Confirmation (texto ou e-mail), Create Invoice, Collect Signature, Print or Save PDF, Delete.

**Campos da API (`JobDetails`)**: jobNumber, title, jobType (ONE_OFF/RECURRING), jobStatus, lineItems {name, description, quantity, unitPrice, unitCost, totalPrice, taxable}, subtotal, discount {rate, type}, total, startAt, endAt, completedAt, instructions, billingType, invoiceSchedule {billingFrequency}, visitsInfo {first/last date, counts}, quote {requiredDeposit, depositRecords, amounts.outstandingDepositAmount}, request, arrivalWindow.

## Invoices

**Lista**: Overview (Past due, Sent but not due, Draft, com saldo), Issued (30 dias sem hoje), Average invoice, Invoice payment time (dias de emitida a paga, pagas nos últimos 7 dias). Tabela Client · Invoice number · Due date · Subject · Status · Total · Balance. Filtros Status e Due date.

**Estados**: `draft`, `awaiting_payment`, `past_due`, `paid`, `bad_debt`, `voided`.

**Detalhe**: cliente (Billing address, Property address), Invoice #, Invoice for (Job), Issued, Viewed in Client Hub, Payment terms, Due date, Paid, Salesperson. Product / Service com Subtotal, Discount, Total; depois uma linha por pagamento ("Deposit collected · data", "Payment · data", em negativo), Invoice balance e Account balance. Seguem Contract / Disclaimer e Notes. Na lateral ficam Client hub payments e Client view (mostrar quantidades, preços, saldo da conta, carimbo de atraso).

**More** (aberta): Send as Text/Email, Create Similar Invoice, Preview as Client, Collect Signature, Print or Save PDF, Close Invoice, Delete, Void Invoice. Paga: botão Re-open Invoice.

**Close Invoice**: sem pagamento (fica Paid mesmo com saldo), com pagamento, ou Bad Debt (o saldo é abatido).

**Prazos**: Due upon receipt, Net 15, Net 30, Net 45, Custom.

## Payments

**Registo de pagamento** (`PaymentRecord`): amount, entryDate, paymentType (BANK_TRANSFER, CASH, CHECK, CREDIT_CARD, PAYPAL, OTHER), adjustmentType (PAYMENT, DEPOSIT, …), details ("Payment applied to Invoice #595"), confirmationNumber, paymentOrigin, refunds, disputes. Tem também `allocations[] {amount, invoice}`: um pagamento pode cobrir várias invoices.

**Depósito**: registado na quote (adjustmentType DEPOSIT, `quote` preenchido). Quando a invoice do job dessa quote é criada, entra como "Deposit collected" na invoice. Na lista aparece como "Quote #1936 / Invoice #591".

**Novo pagamento** (`/payments/new?clientId=&invoiceId=`): Payment method (Jobber Payments: cartão; payment record: Other, Bank transfer, Cash, Check, Credit/debit card, PayPal), Transaction Date, Reference #, Details. Depois "Outstanding invoices" com checkbox e Enter Payment por invoice, e o Account balance. Botões Cancel, Save and Email Receipt e Save.

**Lista** (`/payments`): Upcoming payouts, Invoice payment time, Invoices paid on time (60 dias). Tabela Client + documento · Payment date · Payment status · Method · Payout date · Amount. Filtros Status, Method e Date. Separador Payouts e página de disputas (só para Jobber Payments).

**Detalhe**: estado, valor, cliente, Transaction date, Method, Reference number, Details, Applied to. More: Download PDF, Delete. Botão Send Receipt.

## Como o Job To Go modela

- `jobs.status` mantém `scheduled`/`in_progress`/`done`/`cancelled`, que o Schedule e Clients já leem. `done` significa fechado e preenche `closed_at`. O estado da lista é calculado em `lib/jobs/status.ts`.
- `invoices.status`: `draft`, `sent`, `overdue`, `paid`, `bad_debt`, `cancelled` (Voided). Awaiting payment e Past due são calculados pelo `due_on` em `lib/invoices/status.ts`.
- `payments` (kind `payment`/`deposit`, method, amount em pence, `paid_on`, reference, details, `quote_id`) e `payment_allocations` (payment → invoice, amount).
- `invoices.balance` = total − alocações − `bad_debt_amount`, recalculado em `lib/payments/engine.ts`.
- Os depósitos sem alocação de uma quote são aplicados à invoice quando ela é criada a partir do job dessa quote.
- Ficou de fora, por ser exclusivo do Jobber Payments ou de outros módulos: cobrança online, payouts, disputas, refunds, gorjetas, client hub, jobs recorrentes, timesheets e expenses, assinatura e PDF.

## Envio por e-mail e texto, PDF e Preview as Client (observado em 28 out 2026)

Fonte: conta Jobber da Moving London, via Chrome com porta de debug (fluxo REA de observação), sem enviar nada.

**Invoice → More**: "Send as… Text Message / Email", Create Similar Invoice, Preview as Client, Collect Signature, Print or Save PDF, Close Invoice, Delete, Void Invoice.

**Email invoice #609**: To, Subject `Invoice from Moving London Removals & Transport - Removal Service`, Message ("Hi {cliente}, Thank you for your recent business with us. The invoice total is £380.00, with £380.00 to be paid by 28/10/2026. …"), checkbox com `invoice_<id>.pdf` anexado, Attachments, Send me a copy. À direita, preview do e-mail: INVOICE + empresa + logo, valor grande, "Your invoice is due on …", botão View Invoice, a mensagem e o rodapé.

**Text invoice**: "Hi {cliente}, here's your invoice from {empresa} for £380.00." + "View your invoice here: {link curto}". Contador de caracteres.

**Job → More**: Close Job, Create Similar Job, Send Job Follow-up Email, Resend Booking Confirmation Text / Email, Create Invoice, Collect Signature, Print or Save PDF, Delete. A confirmação de reserva por e-mail: "Booking confirmation from {empresa}", "Your booking is confirmed! … Location / Date / Estimated Arrival Time". Por texto: "Good news, your work has been booked! Location / Date / Estimated Arrival Time / View details here {link}". O Jobber não tem Preview as Client no job; o cliente vê o job no Client Hub.

**PDF** (`heavy.getjobber.com/invoices/<id>.pdf`, `/work_orders/<id>.pdf`): logo e empresa (morada | telefone | e-mail | site) no topo de cada página; RECIPIENT à esquerda; à direita caixa cinza-escura "Invoice #609" com Issued, Due e a linha Total; título; tabela com cabeçalho escuro Product/Service · Description · Qty. · Unit Price · Total (o job só tem Qty.); totais à direita e nota à esquerda; "Page x of y"; carimbo PAST DUE.

**Preview as Client da invoice**: Client Hub com empresa no topo, cartão com Invoice #, título, cliente, Issued/Due, estado, tabela e totais.

### Como o Job To Go reproduz

- Um único "Send email & text" (`components/funnel/send-dialog.tsx`) no More de request, quote, job e invoice e no menu do Save de New quote, New job e New invoice. Abas Email (composer + preview HTML ao lado, PDF anexado) e Text message (SMS curto + preview). Um clique envia os dois; o texto fica registado como não enviado até haver fornecedor de SMS.
- Rascunhos em `lib/send/drafts.ts` com os textos acima; entrega em `lib/send/deliver.ts` (Gmail com PDF e logo inline; registo em `email_deliveries`, `sms_deliveries`, `communications` e `activity_log`).
- PDFs em `lib/pdf/document.ts` (pdf-lib, layout acima) para quote, job e invoice; rotas `/api/{quotes,jobs,invoices}/<id>/pdf` e, para o cliente, `/q|/j|/i/<id>/pdf`.
- Preview as Client: `/i/<id>` (invoice) e `/j/<id>` (job), no estilo do Client Hub.

## Home: Today's appointments e Timesheets (observado em 29 out 2026)

Fonte: conta Jobber da Moving London, no Chrome do utilizador via CDP (REA `list-browser-targets`/`inspect-web-page` e captura das respostas GraphQL ao recarregar a Home), só leitura. Nenhuma entrada de tempo foi gravada.

**Today's appointments**: totais em £ (Total, Active, Completed, Overdue, Remaining), botão View Schedule e dois separadores.
- **Visit**: grupos `N OVERDUE`, `N ACTIVE`, `N REMAINING`, `N COMPLETED` (vazio: "No scheduled events"). Cada cartão tem barra de cor pelo tipo, título, janela ("9:00 AM – 3:00 PM" ou "Anytime"), avatares da equipa e valor.
- **Employee**: um bloco por utilizador ativo (avatar, nome, relógio `00:00:00` do tempo registado hoje) com as visitas dele por baixo, e um bloco "Unassigned".

**API**: `TodaysAppointmentsHomeInit` devolve `revenue.revenueByStatus` (ACTIVE, COMPLETED, OVERDUE, REMAINING), `revenueByVisit`, `revenueTotal`, `users` (com status ACTIVATED/DEACTIVATED) e `timeSheetEntries` do dia. `TodaysAppointmentsByStatus(appointmentStatus)` devolve `scheduledItems` (`Event` ou `Visit`). Uma `Visit` traz `title`, `startAt`, `endAt`, `allDay`, `isComplete`, `visitClient`, `job`, `assignedUsers` (vários) e `timeSheetEntries`.

**Timesheets** (`/timesheets`): Day/Week, um bloco por pessoa com Clock in e Add entry. "Create Timesheet Entry": Employee, alvo (jobs, assessments ou categoria, por omissão "General"), Start Date, Start Time, End Time, Hours, Minutes, Notes. Formato de duração da conta: horas e minutos.

### Como o Job To Go modela

- `team_members` (equipa, ativa/desativada), `job_visit_members` (várias pessoas por visita) e `time_entries` (pessoa, job, visita, início, fim nulo enquanto o relógio corre, notas; um relógio a correr por pessoa). Migração `0022_team_time.sql`.
- O Dashboard junta os dois separadores numa lista: os grupos e valores do Visit, e em cada visita a equipa, o tempo de cada pessoa nessa visita, Clock in/out, Assign, Time e "Unassigned". Por cima, uma faixa com o relógio do dia de cada pessoa (o cabeçalho do Employee).
- Estados (`lib/team/time.ts`): Completed se marcada feita; Active com alguém a trabalhar ou dentro da janela; Overdue depois da hora de fim; senão Remaining. Anytime nunca fica Overdue no próprio dia.
- Valor da visita: total do job dividido pelas visitas do job, para não contar o job duas vezes.
- Página do job: secção Labour com todas as entradas, total do job e total por pessoa. Equipa gerida em `/equipa`.

## Home Workflow e cabeças das listas (observado em 24 nov 2026)

Fonte: conta Jobber da Moving London no Chrome do utilizador via CDP (fluxo REA), só leitura: páginas, links e respostas GraphQL (`requestsMetadata`, `quotesMetadata`, `jobsMetadata`, `invoicesMetadata`, `requestKpis`, `jobKpis`).

**Home › Workflow**: quatro colunas com barra de cor no topo (Requests laranja, Quotes bordô, Jobs verde, Invoices azul). Cada coluna é um link para a lista filtrada, e cada linha também:
- Requests: número grande = **New** → `/requests?status=new`; linhas Needs approval → `?status=needs_approval`, Overdue → `?status=overdue`.
- Quotes: **Approved** (aprovadas e ainda sem job) → `/quotes?status=approved`; Draft (n) £ → `?status=draft`; Changes requested (n) £ → `?status=changes_requested`.
- Jobs: **Requires invoicing** → `/jobs?status=requires_invoicing`; Active (n) £ → `?status=active`; Action required (n) £ → `?status=action_required`.
- Invoices: **Awaiting payment** (n e £, inclui as em atraso) → `/invoices?status=awaiting_payment`; Draft (n) → `?status=draft`; Past due (n) £ → `?status=past_due`.
Valores curtos: £1,406, £81.9k.

**Requests (lista)**: Overview (Needs approval, New, Assessment complete, Overdue, Unscheduled, cada um link `?status=`), New requests (Past 30 days, seta ↗), Conversion rate ("Quotes or jobs created from requests in the past 30 days"), cartão Get requests 24/7 (Share Your Form). API `requestKpis`: `newRequestsCount` (recebidos nos 30 dias e ainda New) e `convertedRequestsCount`; taxa = convertidos ÷ (new + convertidos) = 31/32 = 97%.

**Quotes (lista)**: Overview (Draft, Awaiting response, Changes requested, Approved → `?status=`), Conversion rate (só %, 49/197 = 25%), Sent (197, £65k), Converted (49, £15.8k), todos Past 30 days com ↗ para o relatório e seta de tendência contra os 30 dias anteriores. Filtro Status inclui Converted e Archived.

**Jobs (lista)**: Overview (Ending within 30 days, Late, Requires Invoicing, Action Required, Unscheduled), Recent visits (49, £25k, ↑32% contra 37), Visits scheduled (17, £7,425, ↓65% = comparado com as 49 visitas recentes). Com filtro: título "Filtered jobs (22 results)", pílula "Status | Late" e "Clear Filters". "Ending within 30 days" só se aplica a jobs recorrentes.

### Como o Job To Go reproduz

- Dashboard (`components/dashboard/workflow.tsx`, dados em `lib/funnel/dashboard.ts`) com os mesmos números e links. Requests: New; Awaiting review e Overdue (à espera de quote com a data de mudança já passada). Invoices: `/faturas?status=unpaid` (awaiting + past due).
- Listas com o filtro "Status | All" que aplica ao escolher (`FilterBar` + `AutoSubmitSelect`) e "Clear filters". Estados dos requests em `lib/requests/metrics.ts`; filtros das quotes em `lib/quotes/metrics.ts` (`quoteFilterKey`).
- Jobs: estado extra "Active" (tudo o que não está arquivado). "Ending within 30 days" ficou de fora: o Job To Go não tem jobs recorrentes.
- Quotes enviadas sem resposta há 5 dias são arquivadas no 6.º dia (`lib/quotes/auto-archive.ts`), pelo cron diário `/api/cron/archive-quotes` e sempre que a lista de Quotes ou o Dashboard abre. Uma quote desarquivada depois de enviada não volta a ser arquivada. Separador "Archived (n)" na lista.

## Página do cliente (observado em 9 dez 2026)

Fonte: conta Jobber da Moving London (`/clients/:id?tab=info|communication|media`), via Chrome com porta de debug (fluxo REA), só leitura.

**Cabeçalho**: ícone de pessoa + estado (Active), botões Email, More (Send Login Email, Log in as Client, Archive, Merge Client, Delete Client) e Create (Client, Request, Quote, Job, Invoice). Nome a 36px/900 com lápis de editar. Duas colunas de metadados com linhas separadoras: Main phone, Main email | Payment terms, Lead source, Ask for a review.

**Separadores**: Client information, Communication, Files and media (sublinhado verde no ativo).

**Client information**: Properties (+, cada morada com mapa e lápis, e os detalhes da morada), faixa Contacts com "Add Contact" (diálogo com título, nome, role, telefone, e-mail), Work overview (+ com Request/Quote/Job/Invoice; chip Status Active/All; chips por tipo; tabela Item · Date · Status · Amount, ex.: "Invoice #673 / Removal Service · Due on 8 Dec 2026 · Past due · Total / Balance"), Billing (+ com Collect payment, Record deposit, Invoice, Statement, Set initial balance; tabela Item · Applied to · Date · Amount e rodapé Current balance), faixa Payment methods, Client schedule (+ com Request/Task; filtros Type e Status; tabela Schedule · Title · Assigned · menu "Mark as incomplete"; linhas concluídas a cinzento) e Recent pricing (Line item · Quoted · Job, com data).

**Communication**: um cartão com uma linha por envio (ícone e-mail/SMS, "To: nome, endereço", data, assunto a negrito + " - " + texto em 2 linhas, etiqueta Sent/Delivered). Clicar abre diálogo com Sent on, Status, From, To e a mensagem em texto.

**Files and media**: "All files (N results)", pesquisa, Source (Client, Requests, Quotes, Jobs, Invoices, com Select all), File type, Date. Miniaturas 152px agrupadas por dia; clicar abre ecrã inteiro com nome, Client, Source (link), Added, Added by, miniaturas do mesmo dia e a imagem com Download e Abrir. Rodapé "Showing 1 - 3 of 3 items", 50/75/100 por página, anterior/seguinte.

**Painel direito**: Overview (Lifetime value, Current balance com link para Billing), Tags (+ abre "Add tags" com Cancel/Save), Last communication (data, assunto, Read more…, seta para Communication), Notes (caixa tracejada "Leave an internal note…").

**No Job To Go**: `app/(admin)/clientes/[id]/page.tsx` com `components/clients/client-view.tsx` (diálogos, menus, chips), `client-panels.tsx` (Tags, Notes, Communication, galeria) e `lib/clients/detail-queries.ts` (Billing, Client schedule, Recent pricing). Fontes de ficheiros: Client (upload manual) e Requests. Ficam de fora: login do cliente, merge, statements, saldo inicial, métodos de pagamento guardados.

## Finance (Payments + Expenses), observado em 17 dez 2026

Fonte: separador Payouts de `/payments?tab=payouts` na conta Jobber da Moving London, via Chrome com porta de debug (fluxo REA de observação; os pop-overs foram abertos e fechados sem aplicar filtro).

**Filtros do Payouts**: pill **Method** (combobox: All, Standard, Instant) e pill **Date** (botão "Select Date Range", "Date | All") que abre um pop-over com o select "Date range": All, Last week, Last 30 days, Last month, This month, This year, Last 12 months, Custom range. Custom range mostra Start date e End date (dd/mm/aaaa, com calendário) e o botão Apply. Tabela: Date, Type, Payout status, Amount; botão Email CSV.

**Como o Job To Go modela** (migração 0031):
- Menu "Finance" (rota `/pagamentos`) com os separadores Payments (`/pagamentos`) e Expenses (`/despesas`), mais Payment methods (`/pagamentos/metodos`).
- Métodos fixos: bank transfer, credit/debit card, cash, cheque, PayPal, Stripe. Bank transfer e card têm contas (`payment_accounts`: nome + banco/fornecedor); cada pagamento com esses métodos grava `payments.account_id` (obrigatório enquanto houver contas activas do método). Conta com pagamentos só é arquivada, nunca apagada.
- Payments mostra uma caixa por conta de bank transfer com o recebido no período do filtro Date (ou últimos 30 dias).
- Expenses junta as despesas (`expenses`, com `fixed`) e o labour dos timesheets (entradas terminadas, horas × taxa, agrupadas por job e dia). Caixas Total, Fixed, Labour e Others; filtros Method e Date iguais aos do Payouts.

## Timesheets completo (observado em 19 dez 2026)

Fonte: conta Jobber da Moving London no Chrome do utilizador via CDP (aba nova, respostas GraphQL e HTML dos iframes Rails), só leitura. Os diálogos foram abertos e fechados com Cancel, e nada foi gravado, aprovado nem pago.

**Rotas**: `/timesheets?view=day|week` (React + GraphQL), `/timesheets/approvals` (iframe `/time_sheet/approvals/injected_show`, formulário `POST /time_sheet/approvals`), `/timesheets/payroll` (iframe `/employee_costs/injected_index`, por pessoa `/employee_costs/:userId`, formulário `PUT` com "Mark Paid"). Botão **Settings** abre um painel com Display e Timers.

**Day view** (`TimeSheetDayView`): data por extenso, setas, Today, Day/Week, Expand all/Collapse all e filtro "Team | All", que escolhe várias pessoas. Há um bloco recolhível por pessoa com o total do dia; o total fica verde com um ponto quando o relógio está a correr. Aberto, mostra uma tabela Title (link do job "Removal Service (#837)", cliente, "Scheduled: 9:00 - 11:00"), Notes, Start time, End time ("-" enquanto corre) e Duration, com um pin quando há localização. Por baixo ficam Clock in/Clock out, Add entry e Try Labelled Time (upsell).

**Week view** (`TimeSheetWeekView` + `TimeSheetUserDetail` ao abrir): colunas Mon–Sun e Total, uma linha por pessoa com o total de cada dia e um triângulo de aviso quando o dia é `ABNORMALLY_HIGH` (8h30 normal, 9h30 sinalizado: limite acima de 9h). Aberta, mostra uma linha por job (`timeSheetEntriesByGroup.byJob`) ou categoria ("General"), com células por dia, a linha **Tracked time** e Add entry.

**TimeSheetEntry**: `startAt`, `finalDuration`, `ticking`, `label` ("Cliente - Serviço"), `note`, `timeSheetCategory` (GENERAL), `payable`, `approved`, `job`, `targetItem` (Visit com janela, ou Job), `startEntryWaypoint` e `stopEntryWaypoint` (lat/lng do clock in/out na app móvel).

**New time entry**: Employee, "Search jobs, assessments, or categories" (`TimesheetJobSelect`: jobs com visita do empregado nesse dia, depois jobs ativos, depois categorias, por omissão General), Start Date, Start Time 09:00, End Time 17:00, Hours 8, Minutes 0 e Notes. **Edit time entry** junta Select visit (`TimesheetJobVisitsSelect`), **Timesheet history** e Delete. O histórico (`TimeSheetAuditEvents`) regista CREATE/UPDATE com ator e `targetChanges` (start_at, duration_in_seconds, user_labour_rate…), por exemplo "Andre started the timer", "stopped the timer" e "Moving London edited · 2 changes: Duration 2h 50m → 3h 0m".

**Approve timesheets**: data "Approve to" com slider, uma caixa por pessoa com checkbox, as horas até essa data (h:mm) e os dias por aprovar agrupados por semana ("Nov 8 · Sunday · 4:00"). Ao lado aparece "No logged hours awaiting approval for:". O limite é de 3 meses de cada vez ("You can approve up to 3 months at a time").

**Confirm payroll**: tabela Name, Expenses, Hours (h:mm por pagar) e Status (Awaiting payment / Paid), com a linha a abrir a pessoa. A página da pessoa ("Andre Campanini's Expenses") tem Logged hours com "Paid to" e slider (abre no dia mais antigo por pagar) e a lista de dias com ícone laranja quando não aprovado. Ao lado ficam Reimbursable job expenses e o Payroll summary (Total hours). A nota diz "Unapproved hours have been included and will be automatically approved if marked paid", seguida de Mark Paid / Cancel.

**Settings › Display**: Duration total format ("Hours and minutes (8h 15m)" / "Hours (8.25 hrs)") e Pay period (dia em que começa, Monday na conta). Timers: Crew control e Timer categories (upsell, ficou de fora).

### Como o Job To Go modela (migração 0032)

- `time_entries`: `category` (general/travel/break/office; sem job = categoria), `approved_at`, `paid_at`. A tabela `time_entry_events` é preenchida por trigger: start/stop com o nome da pessoa, create/update/approve/paid com o ator e as mudanças (duração, início, pessoa, job, visita, notas, taxa).
- `timesheet_settings`: formato da duração e dia de início da semana/período de pagamento.
- `expenses.member_id` e `reimbursed_at`: despesas pagas por alguém da equipa ("Reimburse to" no editor de Finance › Expenses), pagas com o payroll.
- `/horas`: Day/Week, Expand all, filtro Team, alerta acima de 9h, Clock in em visita, job ou General, Add entry e edição com histórico e Delete. Inclui também caixas de Tracked time, Labour to pay e Awaiting approval, e a coluna Pay, que o Jobber não tem.
- `/horas/aprovar` e `/horas/payroll[/id]` seguem o Jobber; o payroll mostra ainda Labour em £ e o total a pagar (horas × taxa + despesas).

## New Quote · client property (observed 2026-12-19)

- "Select a client" lists each client with their property address under the name, then email · phone and an Active/Lead pill.
- Once picked, the client card shows name, property address (underlined on hover), phone and email, plus a "…" menu: View client profile, Edit client details, **Change property**, Change client.
- Change property swaps the address for a "Select a property" combobox listing the client's properties and "Create new property".
- The property chosen on the quote stays on the job and the invoice made from it.

Job To Go: the address on the client card is clickable and lists the client's properties, then every collection/delivery address of their requests and jobs (newest first). The pick is saved in `quotes.property_address` and copied to `jobs` and `invoices` (migration 0033). A quote made from a request still takes the request's collection address.

## App móvel e permissões (observado em modo leitura, dezembro de 2026)

- Perfis de permissão: Field crew, Senior field crew, Crew lead, Manager e Custom.
- **Field crew:** vê a própria agenda e conclui os seus serviços, usa o próprio timer, põe notas e fotos nos seus jobs. Não vê a agenda dos outros, não altera a agenda, não cria nem edita timesheets e não vê preços.
- Um job concluído pela equipa fica em Action Required: quem fecha e fatura é o escritório.
- Uma nota tem autor, data, ligação ao registo e localização.
- O checklist do serviço é um job form anexado automaticamente à visita.
- Rotas: `/manage_team/<id>`, `/job_forms`, `/timesheets` (`/approvals`, `/payroll`), `/schedule/month/…`, `/jobs/<id>`, `/invoices/<id>`, `/payments/new`, `/expenses`.
