export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type FinancialContext = "personal" | "professional";
export type AccountType =
  | "checking"
  | "savings"
  | "investment"
  | "credit_card"
  | "cash"
  | "other";
export type CategoryKind = "income" | "expense";
export type SupportedCurrency = "BRL" | "USD" | "EUR";
export type TransactionType = "income" | "expense";
export type TransactionStatus = "pending" | "completed";
export type TransferDirection = "outflow" | "inflow";
export type CreditCardBrand =
  | "visa"
  | "mastercard"
  | "elo"
  | "amex"
  | "hipercard"
  | "other";
export type CreditCardPurchaseStatus = "active" | "cancelled";
export type CreditCardEntryKind = "purchase" | "refund" | "cashback";
export type SavedFinancialReportType =
  | "income-expense"
  | "fixed-expenses"
  | "period-comparison"
  | "asset-performance"
  | "asset-performance-general"
  | "net-worth-evolution"
  | "cash-flow-forecast";
export type FinancialGoalType =
  | "emergency_fund"
  | "travel"
  | "home_purchase"
  | "renovation"
  | "financial_independence"
  | "financing_payoff";
export type FinancialGoalStatus =
  | "active"
  | "paused"
  | "completed"
  | "archived";
export type FinancialGoalLinkType = "account" | "investment" | "financing";
export type MonthlyCheckinStatus = "open" | "closed";
export type FinancialGoalContributionSource =
  | "manual"
  | "transaction"
  | "investment";
export type CreditCardInstallmentStatus =
  | "pending"
  | "invoiced"
  | "paid"
  | "cancelled";
export type CreditCardInvoiceStatus = "open" | "closed" | "paid" | "overdue";
export type TransactionOriginType =
  | "manual"
  | "credit_card_invoice_payment"
  | "investment"
  | "system";
export type RecurrenceFrequency = "weekly" | "monthly" | "yearly";
export type RecurringTransactionState = "active" | "suspended" | "ended";
export type NetWorthItemKind = "asset" | "liability";
export type NetWorthItemType =
  | "real_estate"
  | "vehicle"
  | "other_asset"
  | "financing"
  | "loan"
  | "other_debt";
export type InvestmentClass =
  | "fixed_income"
  | "stock"
  | "fund"
  | "etf"
  | "real_estate_fund"
  | "pension"
  | "crypto";
export type InvestmentType =
  | "treasury"
  | "cdb"
  | "lci_lca"
  | "debenture"
  | "other_fixed_income"
  | "stock"
  | "fii"
  | "etf"
  | "variable_fund"
  | "pension"
  | "crypto";
export type InvestmentCashFlowType =
  | "contribution"
  | "redemption"
  | "income";
export type InvestmentIncomeType =
  | "interest_on_capital"
  | "dividend"
  | "bonus"
  | "other";
export type InvestmentAccountEventType =
  | "contribution"
  | "redemption"
  | InvestmentIncomeType;
export type ImportFileType = "csv" | "ofx" | "qif" | "pdf";
export type ImportJobStatus =
  | "review"
  | "ready"
  | "completed"
  | "cancelled"
  | "failed";
export type ImportRowStatus =
  | "needs_review"
  | "valid"
  | "duplicate"
  | "ignored"
  | "imported"
  | "error";
export type FinancialReportBasis = "competence" | "cash";
export type CreditCardPaymentState = "active" | "reversed";
export type FinancingProductType = "financing" | "loan";
export type FinancingContractStatus = "active" | "settled" | "archived";
export type FinancingPaymentStatus = "paid" | "scheduled";
export type FinancingReductionType = "term" | "payment";
export type FinancingImportStatus =
  | "review"
  | "completed"
  | "cancelled"
  | "failed";

export type Profile = {
  id: string;
  full_name: string;
  preferred_currency: SupportedCurrency;
  created_at: string;
  updated_at: string;
};

export type Account = {
  id: string;
  user_id: string;
  name: string;
  logo_url?: string | null;
  badge_text?: string | null;
  type: AccountType;
  context: FinancialContext;
  currency: SupportedCurrency;
  opening_balance_minor: number;
  opening_balance_date: string;
  tax_deductible_pension?: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

export type Category = {
  id: string;
  user_id: string;
  group_id: string;
  parent_id: string | null;
  name: string;
  kind: CategoryKind;
  context: FinancialContext;
  is_system: boolean;
  is_fixed_expense: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CategoryGroup = {
  id: string;
  user_id: string;
  name: string;
  kind: CategoryKind;
  context: FinancialContext;
  is_system: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

export type Transaction = {
  id: string;
  user_id: string;
  account_id: string;
  category_id: string | null;
  transaction_type: TransactionType;
  description: string;
  amount_minor: number;
  transaction_date: string;
  scheduled_date?: string | null;
  status: TransactionStatus;
    notes: string | null;
    is_subscription: boolean;
  is_active: boolean;
  reconciled_at: string | null;
  origin_type: TransactionOriginType;
  origin_id: string | null;
  credit_card_invoice_id: string | null;
  recurring_transaction_id: string | null;
  created_at: string;
  updated_at: string;
};

export type RecurringTransaction = {
  id: string;
  user_id: string;
  account_id: string;
  category_id: string;
  transaction_type: TransactionType;
  description: string;
  amount_minor: number;
    is_amount_fixed: boolean;
    is_subscription: boolean;
  frequency: RecurrenceFrequency;
  start_date: string;
  end_date: string | null;
  next_occurrence: string;
  notes: string | null;
  is_active: boolean;
  ended_at: string | null;
  created_at: string;
  updated_at: string;
};

export type RecurringTransfer = {
  id: string;
  user_id: string;
  source_account_id: string;
  destination_account_id: string;
  description: string;
  amount_minor: number;
  destination_amount_minor: number;
  frequency: RecurrenceFrequency;
  start_date: string;
  end_date: string | null;
  next_occurrence: string;
  notes: string | null;
  is_active: boolean;
  ended_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CreditCard = {
  id: string;
  user_id: string;
  name: string;
  logo_url?: string | null;
  badge_text?: string | null;
  issuer: string;
  brand: CreditCardBrand;
  last_four_digits: string;
  credit_limit: number;
  closing_day: number;
  due_day: number;
  currency: SupportedCurrency;
  linked_account_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type CreditCardPurchase = {
  id: string;
  user_id: string;
  credit_card_id: string;
  category_id: string | null;
  entry_kind: CreditCardEntryKind;
  description: string;
  total_amount: number;
  purchase_date: string;
  installment_count: number;
  is_recurring: boolean;
  recurring_source_purchase_id?: string | null;
  recurring_reference_month?: string | null;
  status: CreditCardPurchaseStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type CreditCardInvoice = {
  id: string;
  user_id: string;
  credit_card_id: string;
  reference_month: string;
  closing_date: string;
  due_date: string;
  status: CreditCardInvoiceStatus;
  total_amount: number;
  paid_amount: number;
  closed_at: string | null;
  paid_at: string | null;
  payment_account_id: string | null;
  payment_transaction_id: string | null;
  created_at: string;
  updated_at: string;
};

export type CreditCardInstallment = {
  id: string;
  user_id: string;
  purchase_id: string;
  credit_card_id: string;
  invoice_id: string;
  installment_number: number;
  installment_count: number;
  amount: number;
  competence_date: string;
  status: CreditCardInstallmentStatus;
  created_at: string;
  updated_at: string;
};

export type CreditCardPayment = {
  id: string;
  user_id: string;
  credit_card_id: string;
  invoice_id: string;
  source_account_id: string;
  payment_transaction_id: string;
  amount_minor: number;
  payment_date: string;
  state: CreditCardPaymentState;
  reversed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CreditCardCashTransfer = Omit<CreditCardPayment, "updated_at"> & {
  credit_card_name: string;
  reference_month: string;
  source_account_name: string;
  currency: SupportedCurrency;
};

export type CreditCardSummary = CreditCard & {
  used_limit: number;
  available_limit: number;
  current_balance_minor: number;
};

export type Transfer = {
  id: string;
  user_id: string;
  source_account_id: string;
  destination_account_id: string | null;
  destination_credit_card_id: string | null;
  amount_minor: number;
  currency: SupportedCurrency;
  destination_amount_minor: number | null;
  destination_currency: SupportedCurrency | null;
  transaction_date: string;
  status: TransactionStatus;
  description: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type TransferEntry = {
  id: string;
  transfer_id: string;
  user_id: string;
  account_id: string;
  direction: TransferDirection;
  amount_minor: number;
  currency: SupportedCurrency;
  transaction_date: string;
  status: TransactionStatus;
  is_active: boolean;
  reconciled_at: string | null;
  created_at: string;
  updated_at: string;
};

export type AccountBalance = Account & {
  current_balance_minor: number;
  projected_balance_minor: number;
};

export type MonthlyBudget = {
  id: string;
  user_id: string;
  category_id: string;
  reference_month: string;
  currency: SupportedCurrency;
  planned_amount_minor: number;
  created_at: string;
  updated_at: string;
};

export type MonthlyConsumption = {
  user_id: string;
  category_id: string;
  context: FinancialContext;
  currency: SupportedCurrency;
  reference_month: string;
  realized_amount_minor: number;
};

export type MonthlyBudgetActual = MonthlyConsumption & {
  category_kind: CategoryKind;
};

export type MonthlyBudgetProgress = {
  budget_id: string | null;
  user_id: string;
  category_id: string;
  category_name: string;
  context: FinancialContext;
  currency: SupportedCurrency;
  reference_month: string;
  planned_amount_minor: number;
  realized_amount_minor: number;
  available_amount_minor: number;
  percentage_consumed: number | null;
  category_kind: CategoryKind;
};

export type FinancialDashboardMonthlySummary = {
  user_id: string;
  reference_month: string;
  currency: SupportedCurrency;
  income_amount_minor: number;
  expense_amount_minor: number;
  result_amount_minor: number;
  planned_amount_minor: number;
  budget_percentage_consumed: number | null;
};

export type FinancialDashboardExpenseCategory = {
  user_id: string;
  reference_month: string;
  currency: SupportedCurrency;
  category_id: string;
  category_name: string;
  context: FinancialContext;
  expense_amount_minor: number;
};

export type FinancialDashboardMonthlyBasisSummary =
  FinancialDashboardMonthlySummary & {
    basis: FinancialReportBasis;
  };

export type FinancialDashboardExpenseCategoryBasis = Omit<
  FinancialDashboardExpenseCategory,
  "category_id"
> & {
  basis: FinancialReportBasis;
  category_id: string | null;
};

export type FinancialReportCategoryMonthly = {
  basis: FinancialReportBasis;
  user_id: string;
  reference_month: string;
  currency: SupportedCurrency;
  section: CategoryKind;
  row_id: string;
  category_id: string | null;
  group_name: string;
  row_name: string;
  context: FinancialContext;
  amount_minor: number;
};

export type FinancialDashboardUpcomingRecurrence = {
  id: string;
  user_id: string;
  currency: SupportedCurrency;
  account_name: string;
  category_name: string;
  context: FinancialContext;
  transaction_type: TransactionType;
  description: string;
  amount_minor: number;
  frequency: RecurrenceFrequency;
  next_occurrence: string;
};

export type FinancialDashboardInvoice = {
  id: string;
  user_id: string;
  credit_card_id: string;
  credit_card_name: string;
  currency: SupportedCurrency;
  reference_month: string;
  due_date: string;
  status: CreditCardInvoiceStatus;
  effective_status: CreditCardInvoiceStatus;
  total_amount_minor: number;
  outstanding_amount_minor: number;
};

export type NetWorthItem = {
  id: string;
  user_id: string;
  kind: NetWorthItemKind;
  item_type: NetWorthItemType;
  name: string;
  currency: SupportedCurrency;
  current_value_minor: number;
  valuation_date: string;
  context: FinancialContext;
  notes: string | null;
  is_active: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

export type NetWorthValuation = {
  id: string;
  item_id: string;
  user_id: string;
  currency: SupportedCurrency;
  value_minor: number;
  valuation_date: string;
  created_at: string;
  updated_at: string;
};

export type NetWorthSummary = {
  user_id: string;
  currency: SupportedCurrency;
  assets_minor: number;
  manual_assets_minor: number;
  investments_minor: number;
  liabilities_minor: number;
  net_worth_minor: number;
};

export type InvestmentPosition = {
  id: string;
  user_id: string;
  institution: string;
  investment_class: InvestmentClass;
  investment_type: InvestmentType;
  asset_name: string;
  currency: SupportedCurrency;
  quantity: string;
  accumulated_cost_minor: number;
  current_value_minor: number;
  position_date: string;
  initial_position_date?: string;
  tax_deductible_pension?: boolean;
  context: FinancialContext;
  history_is_complete: boolean;
  notes: string | null;
  is_active: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

export type InvestmentPositionSnapshot = {
  id: string;
  position_id: string;
  user_id: string;
  currency: SupportedCurrency;
  quantity: string;
  accumulated_cost_minor: number;
  current_value_minor: number;
  position_date: string;
  created_at: string;
  updated_at: string;
};

export type InvestmentCashFlow = {
  id: string;
  position_id: string;
  user_id: string;
  cash_flow_type: InvestmentCashFlowType;
  income_type: InvestmentIncomeType | null;
  transaction_id: string | null;
  source_transfer_id: string | null;
  source_transaction_id: string | null;
  source_account_id: string | null;
  amount_minor: number;
  quantity: string | null;
  cash_flow_date: string;
  notes: string | null;
  position_value_delta_minor: number;
  position_cost_delta_minor: number;
  position_quantity_delta: string;
  created_at: string;
};

export type InvestmentTransferCandidate = {
  entry_id: string;
  transfer_id: string;
  user_id: string;
  account_id: string;
  account_name: string;
  currency: SupportedCurrency;
  context: FinancialContext;
  direction: TransferDirection;
  amount_minor: number;
  transaction_date: string;
  description: string;
  cash_flow_id: string | null;
  position_id: string | null;
  position_asset_name: string | null;
};

export type InvestmentPositionSummary = InvestmentPosition & {
  contributions_minor: number;
  redemptions_minor: number;
  income_minor: number;
  unrealized_appreciation_minor: number;
  total_result_minor: number | null;
};

export type InvestmentPositionPerformanceSummary =
  InvestmentPositionSummary & {
    performance_result_minor: number;
    performance_result_is_estimated: boolean;
    realized_gain_loss_minor: number | null;
    performance_return_basis_minor: number;
    total_return_basis_points: number | null;
    monthly_return_basis_points: number | null;
    annualized_return_basis_points: number | null;
    previous_month_result_minor: number | null;
    previous_month_return_basis_minor: number | null;
    previous_month_return_basis_points: number | null;
  };

export type FinancingImportJob = {
  id: string;
  user_id: string;
  file_name: string;
  file_sha256: string;
  adapter_id: string;
  adapter_version: string;
  status: FinancingImportStatus;
  institution: string;
  contract_reference: string;
  currency: SupportedCurrency;
  amortization_system: string | null;
  indexer: string | null;
  original_principal_minor: number;
  original_term_months: number | null;
  contract_date: string;
  release_date: string | null;
  current_balance_minor: number;
  balance_date: string;
  nominal_annual_rate: string | null;
  effective_annual_rate: string | null;
  cet_annual_rate: string | null;
  cesh_annual_rate: string | null;
  source_page_count: number;
  original_file_discarded_at: string;
  contract_id: string | null;
  confirmed_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
};

export type FinancingScheduleEntry = {
  extra_amortization_minor?: number;
  extra_fgts_minor?: number;
  installments_reduced?: number;
  linked_transaction_id?: string | null;
  id: string;
  contract_id: string;
  user_id: string;
  source_sequence: number;
  installment_number: number;
  due_date: string;
  total_amount_minor: number;
  principal_minor: number;
  interest_minor: number;
  correction_factor: string | null;
  insurance_mip_minor: number;
  insurance_dfi_minor: number;
  service_fee_minor: number;
  penalty_minor: number;
  late_interest_minor: number;
  fgts_minor: number;
  balance_correction_factor: string | null;
  outstanding_balance_minor: number;
  payment_status: FinancingPaymentStatus;
  payment_date: string | null;
  paid_amount_minor: number;
  source_pages: number[];
  created_at: string;
};

export type FinancingImportScheduleRow = Omit<
  FinancingScheduleEntry,
  "contract_id"
> & {
  job_id: string;
};

export type FinancingExtraAmortization = {
  id: string;
  contract_id: string;
  user_id: string;
  source_sequence: number;
  event_date: string;
  reduction_type: FinancingReductionType;
  cash_amount_minor: number;
  fgts_amount_minor: number;
  installments_reduced: number | null;
  source_pages: number[];
  created_at: string;
};

export type FinancingImportExtraAmortization = Omit<
  FinancingExtraAmortization,
  "contract_id"
> & {
  job_id: string;
};

export type FinancingContract = {
  id: string;
  user_id: string;
  net_worth_item_id: string;
  institution: string;
  product_type: FinancingProductType;
  contract_reference: string;
  currency: SupportedCurrency;
  amortization_system: string | null;
  indexer: string | null;
  original_principal_minor: number;
  original_term_months: number | null;
  contract_date: string;
  release_date: string | null;
  current_balance_minor: number;
  balance_date: string;
  nominal_annual_rate: string | null;
  effective_annual_rate: string | null;
  cet_annual_rate: string | null;
  cesh_annual_rate: string | null;
  status: FinancingContractStatus;
  created_at: string;
  updated_at: string;
};

export type FinancingContractSummary = FinancingContract & {
  name: string;
  context: FinancialContext;
  total_paid_minor: number;
  principal_paid_minor: number;
  interest_paid_minor: number;
  charges_paid_minor: number;
  extra_cash_minor: number;
  extra_fgts_minor: number;
  paid_installments: number;
  scheduled_installments: number;
};

export type FinancialGoal = {
  id: string;
  user_id: string;
  name: string;
  goal_type: FinancialGoalType;
  currency: SupportedCurrency;
  target_amount_minor: number;
  target_date: string;
  status: FinancialGoalStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type FinancialGoalContribution = {
  id: string;
  user_id: string;
  goal_id: string;
  contribution_date: string;
  amount_minor: number;
  currency: SupportedCurrency;
  source: FinancialGoalContributionSource;
  description: string | null;
  created_at: string;
};

export type FinancialGoalLink = {
  id: string;
  user_id: string;
  goal_id: string;
  source_type: FinancialGoalLinkType;
  account_id: string | null;
  investment_position_id: string | null;
  financing_contract_id: string | null;
  created_at: string;
};

export type MonthlyFinancialCheckin = {
  id: string;
  user_id: string;
  reference_month: string;
  status: MonthlyCheckinStatus;
  observation: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ImportJob = {
  id: string;
  user_id: string;
  account_id: string | null;
  credit_card_id: string | null;
  file_name: string;
  file_type: ImportFileType;
  file_sha256: string;
  csv_config: Json | null;
  source_adapter_id: string | null;
  source_document_type: string | null;
  status: ImportJobStatus;
  source_row_count: number;
  valid_row_count: number;
  duplicate_row_count: number;
  imported_row_count: number;
  original_file_discarded_at: string;
  expires_at: string | null;
  confirmed_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ImportStagingRow = {
  id: string;
  job_id: string;
  user_id: string;
  source_row_number: number;
  source_external_id: string | null;
  source_date_text: string;
  source_amount_text: string;
  source_description_original: string | null;
  source_pages: number[];
  confidence: number | null;
  record_kind: "transaction" | "transfer" | null;
  source_category_name: string | null;
  transfer_account_name: string | null;
  transfer_account_id: string | null;
  transfer_credit_card_id: string | null;
  transaction_date: string | null;
  description: string | null;
  normalized_description: string | null;
  signed_amount_minor: number | null;
  transaction_type: TransactionType | null;
  amount_minor: number | null;
  account_id: string | null;
  category_id: string | null;
  signature: string | null;
  status: ImportRowStatus;
  validation_code:
    | "invalid_date"
    | "invalid_amount"
    | "missing_description"
    | "unsupported_record"
    | null;
  duplicate_transaction_id: string | null;
  duplicate_transfer_id: string | null;
  is_selected: boolean;
  created_at: string;
  updated_at: string;
};

export type ImportedTransactionSignature = {
  id: string;
  user_id: string;
  account_id: string;
  transaction_id: string | null;
  transfer_id: string | null;
  source_job_id: string | null;
  signature: string;
  created_at: string;
};

export type CriticalOperationEventType =
  | "data_exported"
  | "backup_restored"
  | "account_deletion_requested"
  | "account_deletion_failed"
  | "import_confirmed"
  | "import_cancelled"
  | "import_retention_applied";

export type CriticalOperationEvent = {
  id: string;
  user_id: string;
  event_type: CriticalOperationEventType;
  outcome: "success" | "failure";
  resource_type: string | null;
  created_at: string;
};

export type FinancialReportEntryBySource = FinancialReportCategoryMonthly & {
  source_key: string;
};

export type FinancialReportEntryDetail = {
  basis: FinancialReportBasis;
  user_id: string;
  reference_month: string;
  entry_date: string;
  currency: SupportedCurrency;
  section: "income" | "expense";
  row_id: string;
  category_id: string | null;
  context: FinancialContext;
  source_key: string;
  entry_kind: "transaction" | "investment_income" | "card_installment" | "card_payment";
  entry_id: string;
  description: string;
  amount_minor: number;
};

export type SavedFinancialReport = {
  id: string;
  user_id: string;
  name: string;
  report_type: SavedFinancialReportType;
  filters: Json;
  created_at: string;
  updated_at: string;
};

export type IrpfMonthlyProjectionRecord = {
  user_id: string;
  month_date: string;
  salary_minor: number | null;
  vacation_minor: number | null;
  inss_minor: number | null;
  health_minor: number | null;
  health_reimbursement_minor: number | null;
  pension_minor: number | null;
  withheld_tax_minor: number | null;
  created_at: string;
  updated_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: {
          id: string;
          full_name?: string;
          preferred_currency?: SupportedCurrency;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          full_name?: string;
          preferred_currency?: SupportedCurrency;
          updated_at?: string;
        };
        Relationships: [];
      };
      saved_financial_reports: {
        Row: SavedFinancialReport;
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          report_type: SavedFinancialReportType;
          filters?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          report_type?: SavedFinancialReportType;
          filters?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      irpf_monthly_projections: {
        Row: IrpfMonthlyProjectionRecord;
        Insert: {
          user_id: string;
          month_date: string;
          salary_minor?: number | null;
          vacation_minor?: number | null;
          inss_minor?: number | null;
          health_minor?: number | null;
          health_reimbursement_minor?: number | null;
          pension_minor?: number | null;
          withheld_tax_minor?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Omit<IrpfMonthlyProjectionRecord, "user_id" | "month_date" | "created_at">>;
        Relationships: [];
      };
      accounts: {
        Row: Account;
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          logo_url?: string | null;
          badge_text?: string | null;
          type: AccountType;
          context: FinancialContext;
          currency?: SupportedCurrency;
          opening_balance_minor?: number;
          opening_balance_date?: string;
          tax_deductible_pension?: boolean;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Omit<Account, "id" | "user_id" | "created_at">>;
        Relationships: [];
      };
      categories: {
        Row: Category;
        Insert: {
          id?: string;
          user_id: string;
          group_id: string;
          parent_id?: string | null;
          name: string;
          kind: CategoryKind;
          context: FinancialContext;
          is_system?: boolean;
          is_fixed_expense?: boolean;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<
          Omit<Category, "id" | "user_id" | "is_system" | "created_at">
        >;
        Relationships: [];
      };
      category_groups: {
        Row: CategoryGroup;
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          kind: CategoryKind;
          context: FinancialContext;
          is_system?: boolean;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<
          Omit<CategoryGroup, "id" | "user_id" | "is_system" | "created_at">
        >;
        Relationships: [];
      };
      transactions: {
        Row: Transaction;
        Insert: {
          id?: string;
          user_id: string;
          account_id: string;
          category_id: string | null;
          transaction_type: TransactionType;
          description: string;
          amount_minor: number;
          transaction_date: string;
          scheduled_date?: string | null;
          status?: TransactionStatus;
          notes?: string | null;
          is_subscription?: boolean;
          is_active?: boolean;
          reconciled_at?: string | null;
          origin_type?: TransactionOriginType;
          origin_id?: string | null;
          credit_card_invoice_id?: string | null;
          recurring_transaction_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<
          Omit<
            Transaction,
            | "id"
            | "user_id"
            | "created_at"
            | "origin_type"
            | "origin_id"
            | "credit_card_invoice_id"
            | "recurring_transaction_id"
            | "scheduled_date"
          >
        >;
        Relationships: [];
      };
      recurring_transactions: {
        Row: RecurringTransaction;
        Insert: {
          id?: string;
          user_id: string;
          account_id: string;
          category_id: string;
          transaction_type: TransactionType;
          description: string;
          amount_minor: number;
          is_amount_fixed?: boolean;
          is_subscription?: boolean;
          frequency: RecurrenceFrequency;
          start_date: string;
          end_date?: string | null;
          next_occurrence: string;
          notes?: string | null;
          is_active?: boolean;
          ended_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<
          Omit<
            RecurringTransaction,
            | "id"
            | "user_id"
            | "is_active"
            | "ended_at"
            | "created_at"
            | "updated_at"
          >
        >;
        Relationships: [];
      };
      transfers: {
        Row: Transfer;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      recurring_transfers: {
        Row: RecurringTransfer;
        Insert: {
          id?: string;
          user_id: string;
          source_account_id: string;
          destination_account_id: string;
          description: string;
          amount_minor: number;
          destination_amount_minor: number;
          frequency: RecurrenceFrequency;
          start_date: string;
          end_date?: string | null;
          next_occurrence: string;
          notes?: string | null;
          is_active?: boolean;
          ended_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Omit<RecurringTransfer, "id" | "user_id" | "created_at">>;
        Relationships: [];
      };
      transfer_entries: {
        Row: TransferEntry;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      credit_cards: {
        Row: CreditCard;
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          logo_url?: string | null;
          badge_text?: string | null;
          issuer: string;
          brand: CreditCardBrand;
          last_four_digits: string;
          credit_limit?: number;
          closing_day: number;
          due_day: number;
          currency?: SupportedCurrency;
          linked_account_id?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<
          Omit<CreditCard, "id" | "user_id" | "created_at" | "updated_at">
        >;
        Relationships: [];
      };
      credit_card_purchases: {
        Row: CreditCardPurchase;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      credit_card_invoices: {
        Row: CreditCardInvoice;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      credit_card_installments: {
        Row: CreditCardInstallment;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      credit_card_payments: {
        Row: CreditCardPayment;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      monthly_budgets: {
        Row: MonthlyBudget;
        Insert: {
          id?: string;
          user_id: string;
          category_id: string;
          reference_month: string;
          currency: SupportedCurrency;
          planned_amount_minor?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          planned_amount_minor?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      net_worth_items: {
        Row: NetWorthItem;
        Insert: {
          id?: string;
          user_id: string;
          kind: NetWorthItemKind;
          item_type: NetWorthItemType;
          name: string;
          currency: SupportedCurrency;
          current_value_minor: number;
          valuation_date: string;
          context: FinancialContext;
          notes?: string | null;
          is_active?: boolean;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<
          Pick<
            NetWorthItem,
            | "item_type"
            | "name"
            | "current_value_minor"
            | "valuation_date"
            | "context"
            | "notes"
            | "is_active"
            | "archived_at"
          >
        >;
        Relationships: [];
      };
      net_worth_valuations: {
        Row: NetWorthValuation;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      investment_positions: {
        Row: InvestmentPosition;
        Insert: {
          id?: string;
          user_id: string;
          institution: string;
          investment_class: InvestmentClass;
          investment_type: InvestmentType;
          asset_name: string;
          currency: SupportedCurrency;
          quantity: string;
          accumulated_cost_minor: number;
          current_value_minor: number;
          position_date: string;
          initial_position_date?: string;
          tax_deductible_pension?: boolean;
          context: FinancialContext;
          history_is_complete?: boolean;
          notes?: string | null;
          is_active?: boolean;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<
          Pick<
            InvestmentPosition,
            | "institution"
            | "investment_class"
            | "investment_type"
            | "asset_name"
            | "quantity"
            | "accumulated_cost_minor"
            | "current_value_minor"
            | "position_date"
            | "initial_position_date"
            | "tax_deductible_pension"
            | "context"
            | "history_is_complete"
            | "notes"
            | "is_active"
            | "archived_at"
          >
        >;
        Relationships: [];
      };
      investment_position_snapshots: {
        Row: InvestmentPositionSnapshot;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      investment_cash_flows: {
        Row: InvestmentCashFlow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      financing_import_jobs: {
        Row: FinancingImportJob;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      financing_import_schedule_rows: {
        Row: FinancingImportScheduleRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      financing_import_extra_amortizations: {
        Row: FinancingImportExtraAmortization;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      financing_contracts: {
        Row: FinancingContract;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      investment_benchmark_months: {
        Row: { code: string; reference_month: string; return_percent: number; source: string; synced_at: string };
        Insert: { code: string; reference_month: string; return_percent: number; source: string; synced_at?: string };
        Update: { return_percent?: number; source?: string; synced_at?: string };
        Relationships: [];
      };
      financing_schedule_entries: {
        Row: FinancingScheduleEntry;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      financing_amortization_sources: {
        Row: { contract_id: string; installment_number: number; fgts_amount_minor: number };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      financing_extra_amortizations: {
        Row: FinancingExtraAmortization;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      financial_goals: {
        Row: FinancialGoal;
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          goal_type: FinancialGoalType;
          currency: SupportedCurrency;
          target_amount_minor: number;
          target_date: string;
          status?: FinancialGoalStatus;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<
          Omit<FinancialGoal, "id" | "user_id" | "created_at" | "updated_at">
        >;
        Relationships: [];
      };
      financial_goal_contributions: {
        Row: FinancialGoalContribution;
        Insert: {
          id?: string;
          user_id: string;
          goal_id: string;
          contribution_date: string;
          amount_minor: number;
          currency: SupportedCurrency;
          source?: FinancialGoalContributionSource;
          description?: string | null;
          created_at?: string;
        };
        Update: Partial<
          Omit<FinancialGoalContribution, "id" | "user_id" | "goal_id" | "created_at">
        >;
        Relationships: [];
      };
      financial_goal_links: {
        Row: FinancialGoalLink;
        Insert: {
          id?: string;
          user_id: string;
          goal_id: string;
          source_type: FinancialGoalLinkType;
          account_id?: string | null;
          investment_position_id?: string | null;
          financing_contract_id?: string | null;
          created_at?: string;
        };
        Update: Partial<
          Omit<FinancialGoalLink, "id" | "user_id" | "goal_id" | "created_at">
        >;
        Relationships: [];
      };
      monthly_financial_checkins: {
        Row: MonthlyFinancialCheckin;
        Insert: {
          id?: string;
          user_id: string;
          reference_month: string;
          status?: MonthlyCheckinStatus;
          observation?: string | null;
          closed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<
          Omit<MonthlyFinancialCheckin, "id" | "user_id" | "created_at">
        >;
        Relationships: [];
      };
      import_jobs: {
        Row: ImportJob;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      import_staging_rows: {
        Row: ImportStagingRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      imported_transaction_signatures: {
        Row: ImportedTransactionSignature;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      critical_operation_events: {
        Row: CriticalOperationEvent;
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: {
      account_forecast_balances: {
        Row: AccountBalance;
        Relationships: [];
      };
      account_balances: {
        Row: AccountBalance;
        Relationships: [];
      };
      credit_card_summaries: {
        Row: CreditCardSummary;
        Relationships: [];
      };
      credit_card_cash_transfers: {
        Row: CreditCardCashTransfer;
        Relationships: [];
      };
      monthly_consumption: {
        Row: MonthlyConsumption;
        Relationships: [];
      };
      monthly_budget_progress: {
        Row: MonthlyBudgetProgress;
        Relationships: [];
      };
      monthly_budget_actuals: {
        Row: MonthlyBudgetActual;
        Relationships: [];
      };
      financial_dashboard_monthly_summary: {
        Row: FinancialDashboardMonthlySummary;
        Relationships: [];
      };
      financial_dashboard_expense_categories: {
        Row: FinancialDashboardExpenseCategory;
        Relationships: [];
      };
      financial_dashboard_monthly_basis: {
        Row: FinancialDashboardMonthlyBasisSummary;
        Relationships: [];
      };
      financial_dashboard_expense_categories_basis: {
        Row: FinancialDashboardExpenseCategoryBasis;
        Relationships: [];
      };
      financial_report_category_monthly: {
        Row: FinancialReportCategoryMonthly;
        Relationships: [];
      };
      financial_report_entries_by_source: {
        Row: FinancialReportEntryBySource;
        Relationships: [];
      };
      financial_report_entry_details: {
        Row: FinancialReportEntryDetail;
        Relationships: [];
      };
      financial_dashboard_upcoming_recurrences: {
        Row: FinancialDashboardUpcomingRecurrence;
        Relationships: [];
      };
      financial_dashboard_invoices: {
        Row: FinancialDashboardInvoice;
        Relationships: [];
      };
      net_worth_summary: {
        Row: NetWorthSummary;
        Relationships: [];
      };
      investment_position_summary: {
        Row: InvestmentPositionSummary;
        Relationships: [];
      };
      investment_transfer_candidates: {
        Row: InvestmentTransferCandidate;
        Relationships: [];
      };
      financing_contract_summaries: {
        Row: FinancingContractSummary;
        Relationships: [];
      };
    };
    Functions: {
      generate_all_recurring_forecasts: {
        Args: { target_until: string; review_overrides?: Json };
        Returns: number;
      };
      generate_one_recurring_transfer: {
        Args: {
          target_recurring_id: string;
          target_transaction_date: string;
          target_amount_minor: number;
          target_destination_amount_minor: number;
        };
        Returns: string;
      };
      ensure_card_subscription_horizon: {
        Args: { target_card_id?: string | null };
        Returns: number;
      };
      generate_one_recurring_transaction: {
        Args: { target_recurring_id: string; target_transaction_date: string; target_amount_minor: number };
        Returns: string;
      };
      update_automatic_transaction_date: {
        Args: { target_transaction_id: string; target_transaction_date: string };
        Returns: string;
      };
        update_recurring_occurrence: {
          Args: {
            target_transaction_id: string;
            target_description: string;
            target_amount_minor: number;
            target_transaction_date: string;
            target_notes: string | null;
          };
          Returns: string;
        };
      confirm_recurring_transaction: {
        Args: {
          target_transaction_id: string;
          target_account_id: string;
          target_transaction_type: TransactionType;
          target_category_id: string;
          target_description: string;
          target_amount_minor: number;
          target_transaction_date: string;
          target_notes: string | null;
        };
        Returns: string;
      };
      confirm_recurring_rule_occurrence: {
        Args: {
          target_recurring_id: string;
          target_account_id: string;
          target_transaction_type: TransactionType;
          target_category_id: string;
          target_description: string;
          target_amount_minor: number;
          target_transaction_date: string;
          target_notes: string | null;
        };
        Returns: string;
      };
      link_investment_bank_income: {
        Args: {
          target_position_id: string;
          target_transaction_id: string;
          target_income_type: InvestmentIncomeType;
          target_notes?: string | null;
        };
        Returns: string;
      };
      create_investment_account_entry: {
          Args: {
            target_account_id: string;
            target_position_id: string | null;
            target_event_type: InvestmentAccountEventType;
          target_description: string;
          target_amount_minor: number;
          target_quantity: string | null;
            target_transaction_date: string;
            target_notes?: string | null;
            target_create_position?: boolean;
            target_new_institution?: string | null;
            target_new_investment_class?: InvestmentClass | null;
            target_new_investment_type?: InvestmentType | null;
            target_new_asset_name?: string | null;
          };
        Returns: string;
      };
      create_planned_investment_income: {
        Args: {
          target_account_id: string;
          target_position_id: string;
          target_event_type: InvestmentIncomeType;
          target_description: string;
          target_amount_minor: number;
          target_quantity: string | null;
          target_transaction_date: string;
          target_notes?: string | null;
        };
        Returns: string;
      };
      link_investment_transfer_entry: {
        Args: {
          target_account_id: string;
          target_transfer_entry_id: string;
          target_position_id: string | null;
          target_event_type: InvestmentAccountEventType;
          target_quantity: string | null;
          target_notes?: string | null;
          target_create_position?: boolean;
          target_new_institution?: string | null;
          target_new_investment_class?: InvestmentClass | null;
          target_new_investment_type?: InvestmentType | null;
          target_new_asset_name?: string | null;
        };
        Returns: string;
      };
      create_investment_cash_flow: {
        Args: {
          target_position_id: string;
          target_cash_flow_type: InvestmentCashFlowType;
          target_amount_minor: number;
          target_quantity: string | null;
          target_cash_flow_date: string;
          target_notes?: string | null;
        };
        Returns: string;
      };
      update_investment_cash_flow: {
        Args: {
          target_cash_flow_id: string;
          target_amount_minor: number;
          target_quantity: string | null;
          target_cash_flow_date: string;
          target_description: string | null;
          target_notes: string | null;
        };
        Returns: string;
      };
      delete_investment_cash_flow: {
        Args: { target_cash_flow_id: string };
        Returns: string;
      };
      delete_investment_position_snapshot: {
        Args: { target_snapshot_id: string };
        Returns: string;
      };
      delete_investment_position: {
        Args: { target_position_id: string };
        Returns: boolean;
      };
      delete_net_worth_valuation: {
        Args: { target_valuation_id: string };
        Returns: string;
      };
      delete_net_worth_item: {
        Args: { target_item_id: string };
        Returns: boolean;
      };
      delete_category_with_replacement: {
        Args: {
          target_category_id: string;
          replacement_category_id?: string | null;
        };
        Returns: boolean;
      };
      delete_category_group_with_replacement: {
        Args: {
          target_group_id: string;
          replacement_group_id?: string | null;
        };
        Returns: boolean;
      };
      delete_archived_account: {
        Args: { target_account_id: string };
        Returns: boolean;
      };
      seed_default_categories: {
        Args: { target_user_id: string };
        Returns: undefined;
      };
      create_transfer: {
        Args: {
          source_account_id: string;
          destination_account_id: string;
          amount_minor: number;
          transaction_date: string;
          transfer_status: TransactionStatus;
          transfer_description?: string | null;
          transfer_notes?: string | null;
        };
        Returns: string;
      };
      create_account_transfer: {
        Args: {
          source_account_id: string;
          destination_account_id: string;
          source_amount_minor: number;
          destination_amount_minor: number;
          transaction_date: string;
          transfer_status: TransactionStatus;
          transfer_description?: string | null;
          transfer_notes?: string | null;
        };
        Returns: string;
      };
      update_transfer: {
        Args: {
          target_transfer_id: string;
          source_account_id: string;
          destination_account_id: string;
          amount_minor: number;
          transaction_date: string;
          transfer_status: TransactionStatus;
          transfer_description?: string | null;
          transfer_notes?: string | null;
        };
        Returns: boolean;
      };
      create_credit_card_transfer: {
        Args: {
          source_account_id: string;
          destination_credit_card_id: string;
          amount_minor: number;
          transaction_date: string;
          transfer_status: TransactionStatus;
          transfer_description?: string | null;
          transfer_notes?: string | null;
        };
        Returns: string;
      };
      update_credit_card_transfer: {
        Args: {
          target_transfer_id: string;
          source_account_id: string;
          destination_credit_card_id: string;
          amount_minor: number;
          transaction_date: string;
          transfer_status: TransactionStatus;
          transfer_description?: string | null;
          transfer_notes?: string | null;
        };
        Returns: boolean;
      };
      set_transfer_active: {
        Args: {
          target_transfer_id: string;
          active: boolean;
        };
        Returns: boolean;
      };
      set_account_entry_reconciled: {
        Args: {
          target_entry_type: "transaction" | "transfer_entry";
          target_entry_id: string;
          target_reconciled: boolean;
        };
        Returns: boolean;
      };
      create_credit_card_purchase_custom: {
        Args: {
          target_credit_card_id: string;
          target_category_id: string | null;
          purchase_description: string;
          purchase_total_amount: number;
          target_purchase_date: string;
          target_installment_count: number;
          target_installment_amounts: number[];
          purchase_is_recurring?: boolean;
          purchase_notes?: string | null;
          purchase_entry_kind?: CreditCardEntryKind;
          target_invoice_id?: string | null;
        };
        Returns: string;
      };
      create_credit_card_invoice_entry: {
        Args: {
          target_invoice_id: string;
          target_category_id: string | null;
          target_entry_kind: CreditCardEntryKind;
          target_description: string;
          target_amount_minor: number;
          target_entry_date: string;
          target_notes?: string | null;
        };
        Returns: string;
      };
      update_credit_card_purchase_custom: {
        Args: {
          target_purchase_id: string;
          target_category_id: string | null;
          purchase_description: string;
          purchase_total_amount: number;
          target_purchase_date: string;
          target_installment_count: number;
          target_installment_amounts: number[];
          purchase_is_recurring?: boolean;
          purchase_notes?: string | null;
          purchase_entry_kind?: CreditCardEntryKind;
          target_invoice_id?: string | null;
        };
        Returns: boolean;
      };
      update_credit_card_installment_amount: {
        Args: {
          target_installment_id: string;
          target_amount_minor: number;
        };
        Returns: boolean;
      };
      cancel_credit_card_purchase: {
        Args: { target_purchase_id: string };
        Returns: boolean;
      };
      update_credit_card_purchase_details: {
        Args: { target_purchase_id: string; target_category_id: string | null; target_description: string; target_notes?: string | null };
        Returns: boolean;
      };
      move_credit_card_purchase_to_next_invoice: {
        Args: { target_purchase_id: string };
        Returns: boolean;
      };
      reopen_credit_card_invoice: {
        Args: { target_invoice_id: string };
        Returns: boolean;
      };
      close_credit_card_invoice: {
        Args: { target_invoice_id: string };
        Returns: boolean;
      };
      set_credit_card_invoice_forecast_account: {
        Args: { target_invoice_id: string; target_account_id: string };
        Returns: string;
      };
      open_zero_credit_card_invoice: {
        Args: { target_card_id: string; target_reference_month: string };
        Returns: string;
      };
      pay_credit_card_invoice: {
        Args: {
          target_invoice_id: string;
          target_account_id: string;
          target_payment_date: string;
        };
        Returns: string;
      };
      reverse_credit_card_invoice_payment: {
        Args: { target_invoice_id: string };
        Returns: boolean;
      };
      reconcile_financing_installment_v2: {
        Args: { contract_id_in: string; entry_id_in: string; transaction_id_in: string; version_in: string; amount_in: number; date_in: string; account_in: string; accept_difference: boolean };
        Returns: undefined;
      };
      create_financing_import_job: {
        Args: {
          target_file_name: string;
          target_file_sha256: string;
          target_adapter_id: string;
          target_adapter_version: string;
          target_contract: Json;
          target_schedule: Json;
          target_extra_amortizations: Json;
        };
        Returns: string;
      };
      confirm_financing_import: {
        Args: {
          target_job_id: string;
          target_name: string;
          target_product_type: FinancingProductType;
          target_context: FinancialContext;
        };
        Returns: string;
      };
      create_manual_financing_contract: {
        Args: {
          target_contract: Json;
          target_schedule: Json;
        };
        Returns: string;
      };
      save_financing_contract: {
        Args: { target_contract_id: string | null; expected_updated_at: string | null; target_contract: Json; target_schedule: Json };
        Returns: string;
      };
      save_financing_contract_with_sources: {
        Args: { target_contract_id: string | null; expected_updated_at: string | null; target_contract: Json; target_schedule: Json };
        Returns: string;
      };
      cancel_financing_import: {
        Args: { target_job_id: string };
        Returns: boolean;
      };
      recurrence_next_date: {
        Args: {
          anchor_date: string;
          current_occurrence: string;
          target_frequency: RecurrenceFrequency;
        };
        Returns: string;
      };
      set_recurring_transaction_state: {
        Args: {
          target_recurring_id: string;
          target_state: RecurringTransactionState;
        };
        Returns: boolean;
      };
      generate_recurring_transactions: {
        Args: { target_until: string };
        Returns: number;
      };
      generate_recurring_transactions_reviewed: {
        Args: { target_until: string; review_overrides?: Json };
        Returns: number;
      };
      copy_previous_month_budgets: {
        Args: {
          target_reference_month: string;
          target_context: FinancialContext;
          target_currency: SupportedCurrency;
        };
        Returns: number;
      };
      create_import_job: {
        Args: {
          target_file_name: string;
          target_file_type: ImportFileType;
          target_file_sha256: string;
          target_csv_config: Json | null;
          target_rows: Json;
        };
        Returns: string;
      };
      configure_import_job: {
        Args: {
          target_job_id: string;
          target_account_id: string;
        };
        Returns: boolean;
      };
      update_account_transfer: {
        Args: {
          target_transfer_id: string;
          source_account_id: string;
          destination_account_id: string;
          source_amount_minor: number;
          destination_amount_minor: number;
          transaction_date: string;
          transfer_status: TransactionStatus;
          transfer_description?: string | null;
          transfer_notes?: string | null;
        };
        Returns: boolean;
      };
      update_linked_investment_transfer: {
        Args: {
          target_transfer_id: string;
          source_account_id: string;
          destination_account_id: string;
          source_amount_minor: number;
          destination_amount_minor: number;
          transaction_date: string;
          transfer_status: TransactionStatus;
          transfer_description: string | null;
          transfer_notes: string | null;
        };
        Returns: boolean;
      };
      configure_credit_card_purchase_import_job: {
        Args: {
          target_job_id: string;
          target_credit_card_id: string;
        };
        Returns: boolean;
      };
      update_import_staging_row: {
        Args: {
          target_row_id: string;
          target_transaction_date: string;
          target_description: string;
          target_signed_amount_minor: number;
          target_category_id: string;
        };
        Returns: boolean;
      };
      update_import_transfer_row: {
        Args: {
          target_row_id: string;
          target_transaction_date: string;
          target_description: string;
          target_signed_amount_minor: number;
          target_transfer_account_id: string;
        };
        Returns: boolean;
      };
      update_import_credit_card_transfer_row: {
        Args: {
          target_row_id: string;
          target_transaction_date: string;
          target_description: string;
          target_signed_amount_minor: number;
          target_credit_card_id: string;
        };
        Returns: boolean;
      };
      update_import_credit_card_purchase_row: {
        Args: {
          target_row_id: string;
          target_transaction_date: string;
          target_description: string;
          target_signed_amount_minor: number;
          target_category_id: string;
        };
        Returns: boolean;
      };
      map_import_qif_category: {
        Args: {
          target_job_id: string;
          target_source_category_name: string;
          target_transaction_type: "income" | "expense";
          target_category_id: string;
        };
        Returns: number;
      };
      map_import_qif_transfer_account: {
        Args: {
          target_job_id: string;
          target_source_account_name: string;
          target_account_id: string;
        };
        Returns: number;
      };
      set_import_staging_row_ignored: {
        Args: {
          target_row_id: string;
          target_ignored: boolean;
        };
        Returns: boolean;
      };
      confirm_import_job: {
        Args: { target_job_id: string };
        Returns: number;
      };
      cancel_import_job: {
        Args: { target_job_id: string };
        Returns: boolean;
      };
      clear_cancelled_import_jobs: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      clear_all_import_jobs: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      record_critical_operation: {
        Args: {
          target_event_type: string;
          target_outcome: string;
          target_resource_type?: string | null;
        };
        Returns: string;
      };
      export_personal_backup: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      restore_personal_backup: {
        Args: { target_backup: Json };
        Returns: Json;
      };
      apply_import_retention: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
    };
    Enums: {
      account_type: AccountType;
      financial_context: FinancialContext;
      transaction_kind: "income" | "expense" | "transfer";
      transaction_status: TransactionStatus;
      transfer_direction: TransferDirection;
      credit_card_brand: CreditCardBrand;
      credit_card_purchase_status: CreditCardPurchaseStatus;
      credit_card_entry_kind: CreditCardEntryKind;
      credit_card_installment_status: CreditCardInstallmentStatus;
      credit_card_invoice_status: CreditCardInvoiceStatus;
      transaction_origin_type: TransactionOriginType;
      recurrence_frequency: RecurrenceFrequency;
      net_worth_kind: NetWorthItemKind;
      net_worth_item_type: NetWorthItemType;
      investment_class: InvestmentClass;
      investment_cash_flow_type: InvestmentCashFlowType;
      investment_income_type: InvestmentIncomeType;
    };
    CompositeTypes: Record<string, never>;
  };
};
