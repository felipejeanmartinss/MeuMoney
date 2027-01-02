import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  parseSupportedPdf,
  PdfImportError,
  type PdfTextDocument,
} from "../src/domain/pdf-imports";
import {
  classifyPdfExtractionError,
  extractSearchablePdfText,
} from "../src/services/finance/pdf-text-extractor";

const pdfFixture = (name: string) =>
  new Uint8Array(
    readFileSync(resolve("tests", "fixtures", "imports", name)),
  );

describe("PDF imports", () => {
  const positionedLine = (
    y: number,
    items: Array<[number, string]>,
  ) => ({
    y,
    text: items.map(([, value]) => value).join(" "),
    items: items.map(([x, text]) => ({ x, y, text })),
  });

  it("parses Itaú account movements, excluding balance-only rows", () => {
    const pageOneLines = [
      positionedLine(720, [[40, "Saldo em conta"]]),
      positionedLine(650, [[40, "Limite da Conta disponível"]]),
      positionedLine(540, [[40, "Extrato conta corrente"]]),
      positionedLine(510, [[40, "Período de visualização: 01/01/2026 até 31/12/2026"]]),
      positionedLine(450, [[40, "Lançamentos"]]),
      positionedLine(420, [[40, "Data"], [100, "Lançamentos"], [256, "Descrição"], [416, "Valor (R$)"], [500, "Saldo (R$)"]]),
      positionedLine(390, [[40, "17/12/2026"], [525, "32,02"]]),
      positionedLine(365, [[40, "17/12/2026"], [100, "PAGAMENTO DE FATURA"], [256, "FATURA PAGA"], [428, "-494,04"]]),
      positionedLine(349, [[256, "ITAU PLATINUM"]]),
    ];
    const pageTwoLines = [
      positionedLine(780, [[40, "Data"], [100, "Lançamentos"], [256, "Descrição"], [416, "Valor (R$)"], [500, "Saldo (R$)"]]),
      positionedLine(755, [[40, "08/12/2026"], [100, "PIX RECEBIDO"], [256, "CLIENTE EXEMPLO"], [439, "50,00"]]),
    ];
    const document: PdfTextDocument = {
      pageCount: 2,
      pages: [
        { pageNumber: 1, lines: pageOneLines.map((line) => line.text), positionedLines: pageOneLines },
        { pageNumber: 2, lines: pageTwoLines.map((line) => line.text), positionedLines: pageTwoLines },
      ],
    };

    const result = parseSupportedPdf(document);
    expect(result.adapter.id).toBe("itau-account-statement-v1");
    expect(result.rows.map((row) => [
      row.transactionDate,
      row.description,
      row.signedAmountMinor,
      row.sourcePages,
      row.validationCode,
    ])).toEqual([
      ["2026-12-17", "PAGAMENTO DE FATURA FATURA PAGA ITAU PLATINUM", -49404, [1], null],
      ["2026-12-08", "PIX RECEBIDO CLIENTE EXEMPLO", 5000, [2], null],
    ]);
  });

  it("parses Itaú invoice purchases across the year boundary, excluding payments and totals", () => {
    const pageOneLines = [
      positionedLine(730, [[460, "Resumo da fatura em R$"]]),
      positionedLine(670, [[242, "Vencimento: 19/01/2026"]]),
      positionedLine(660, [[375, "Total desta fatura"], [545, "335 ,38"]]),
    ];
    const pageTwoLines = [
      positionedLine(715, [[142, "Pa ga me nt os e fet u ad o s"]]),
      positionedLine(690, [[142, "17/1 2"], [170, "Pagamento via conta"], [318, "-379, 45"]]),
      positionedLine(655, [[142, "La nça me nt os : co m pr as e sa qu es"]]),
      positionedLine(623, [[142, "06/ 01"], [169, "UB ER * PEN DINGSA O PAUL O"], [325, "15 ,72"]]),
      positionedLine(614, [[170, "transporte SAO PAULO"]]),
      positionedLine(550, [[142, "29/ 12"], [170, "99*S AO PAULOB R"], [324, "18,80"]]),
      positionedLine(460, [[142, "15/1 2"], [170, "MERCADO EXEMPLO"], [325, "18,83"]]),
      positionedLine(445, [[142, "15/1 2"], [170, "ESTORNO EXEMPLO"], [325, "-2,00"]]),
      positionedLine(345, [[142, "Lan çamen tos no cartão"], [318, "335,38"]]),
    ];
    const document: PdfTextDocument = {
      pageCount: 2,
      pages: [
        { pageNumber: 1, lines: pageOneLines.map((line) => line.text), positionedLines: pageOneLines },
        { pageNumber: 2, lines: pageTwoLines.map((line) => line.text), positionedLines: pageTwoLines },
      ],
    };

    const result = parseSupportedPdf(document);
    expect(result.adapter.id).toBe("itau-credit-card-invoice-v1");
    expect(result.rows.map((row) => [row.transactionDate, row.signedAmountMinor, row.validationCode])).toEqual([
      ["2026-01-06", -1572, null],
      ["2025-12-29", -1880, null],
      ["2025-12-15", -1883, null],
    ]);
  });

  it("extracts and parses the supported anonymous statement layout", async () => {
    const document = await extractSearchablePdfText(
      pdfFixture("anonymous-fixture-bank-statement-v1.pdf"),
    );
    const result = parseSupportedPdf(document);

    expect(document.pageCount).toBe(2);
    expect(result.adapter).toEqual({
      id: "fixture-bank-account-statement-v1",
      bankName: "Banco Exemplo (fixture)",
      documentType: "account_statement",
      layoutVersion: "1",
    });
    expect(result.rows).toHaveLength(3);
    expect(result.rows[0]).toMatchObject({
      sourceRowNumber: 1,
      transactionDate: "2026-03-01",
      description: "MERCADO EXEMPLO",
      sourceDescriptionOriginal: "MERCADO EXEMPLO",
      signedAmountMinor: -12345,
      sourcePages: [1],
      confidence: 0.98,
      validationCode: null,
    });
    expect(result.rows[1]).toMatchObject({
      signedAmountMinor: 125000,
      sourcePages: [1],
    });
    expect(result.rows[2]).toMatchObject({
      transactionDate: "2026-03-03",
      signedAmountMinor: -1590,
      sourcePages: [2],
    });
  });

  it("keeps the layout regression stable across pages", async () => {
    const result = parseSupportedPdf(
      await extractSearchablePdfText(
        pdfFixture("anonymous-fixture-bank-statement-v1.pdf"),
      ),
    );

    expect(
      result.rows.map((row) => [
        row.transactionDate,
        row.sourceDescriptionOriginal,
        row.signedAmountMinor,
        row.sourcePages,
      ]),
    ).toEqual([
      ["2026-03-01", "MERCADO EXEMPLO", -12345, [1]],
      ["2026-03-02", "PAGAMENTO CLIENTE", 125000, [1]],
      ["2026-03-03", "TARIFA EXEMPLO", -1590, [2]],
    ]);
  });

  it("parses the tested Bradesco statement columns without importing balances", async () => {
    const result = parseSupportedPdf(
      await extractSearchablePdfText(
        pdfFixture("anonymous-bradesco-account-statement-v1.pdf"),
      ),
    );

    expect(result.adapter).toMatchObject({
      id: "bradesco-account-statement-v1",
      bankName: "Bradesco",
      layoutVersion: "1",
    });
    expect(
      result.rows.map((row) => ({
        date: row.transactionDate,
        description: row.description,
        amount: row.signedAmountMinor,
        externalId: row.sourceExternalId,
      })),
    ).toEqual([
      {
        date: "2026-07-01",
        description: "TRANSFERENCIA RECEBIDA",
        amount: 125000,
        externalId: "100001",
      },
      {
        date: "2026-07-02",
        description: "PAGAMENTO DE CONTA",
        amount: -24590,
        externalId: "100002",
      },
    ]);
  });

  it("parses Nubank entries and exits using the current section direction", async () => {
    const result = parseSupportedPdf(
      await extractSearchablePdfText(
        pdfFixture("anonymous-nubank-account-statement-v1.pdf"),
      ),
    );

    expect(result.adapter).toMatchObject({
      id: "nubank-account-statement-v1",
      bankName: "Nubank",
      layoutVersion: "1",
    });
    expect(
      result.rows.map((row) => [
        row.transactionDate,
        row.description,
        row.signedAmountMinor,
        row.sourcePages,
      ]),
    ).toEqual([
      ["2026-07-01", "PIX RECEBIDO", 125000, [1]],
      [
        "2026-07-01",
        "TRANSFERENCIA ENVIADA VIA PIX DESTINATARIO ANONIMO",
        -9870,
        [1],
      ],
      ["2026-07-02", "TRANSFERENCIA RECEBIDA", 30000, [2]],
      ["2026-07-02", "PAGAMENTO DE BOLETO", -7590, [2]],
    ]);
  });

  it("rejects a PDF without searchable text as scanned", async () => {
    const document = await extractSearchablePdfText(
      pdfFixture("anonymous-scanned-placeholder.pdf"),
    );

    expect(() => parseSupportedPdf(document)).toThrowError(
      expect.objectContaining({ code: "scanned" }),
    );
  });

  it("rejects a searchable PDF with an unsupported layout", () => {
    const document: PdfTextDocument = {
      pageCount: 1,
      pages: [
        {
          pageNumber: 1,
          lines: [
            "OUTRO DOCUMENTO FINANCEIRO COM TEXTO PESQUISAVEL",
            "SEM LAYOUT CADASTRADO",
          ],
        },
      ],
    };

    expect(() => parseSupportedPdf(document)).toThrowError(
      expect.objectContaining({ code: "unsupported_layout" }),
    );
  });

  it("returns a friendly incompatibility error for an invalid PDF", async () => {
    await expect(
      extractSearchablePdfText(pdfFixture("anonymous-incompatible.pdf")),
    ).rejects.toMatchObject({
      name: "PdfImportError",
      code: "incompatible",
    });
  });

  it("classifies password challenges without requesting or logging a password", () => {
    const error = classifyPdfExtractionError({
      name: "PasswordException",
      message: "No password given",
    });

    expect(error).toBeInstanceOf(PdfImportError);
    expect(error).toMatchObject({ code: "protected" });
    expect(error.message).toContain("protegido por senha");
  });
});
