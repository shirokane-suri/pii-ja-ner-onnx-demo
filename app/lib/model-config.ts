export const MODEL_REPOSITORY = "ssl-jp/pii-ja-ner-onnx";
export const MODEL_REPOSITORY_URL = `https://huggingface.co/${MODEL_REPOSITORY}`;

const modelRevision = process.env.NEXT_PUBLIC_MODEL_REVISION ?? "main";
const defaultModelBaseUrl = `${MODEL_REPOSITORY_URL}/resolve/${modelRevision}`;
const modelBaseUrl = (
  process.env.NEXT_PUBLIC_MODEL_BASE_URL ?? defaultModelBaseUrl
).replace(/\/$/, "");

export const MODEL_URL = `${modelBaseUrl}/model_quantized.onnx`;
export const VOCAB_URL = `${modelBaseUrl}/vocab.txt`;
export const MODEL_BYTES = 110_572_681;

// Snapshot of config.json's id2label mapping. Keep this in sync when changing
// NEXT_PUBLIC_MODEL_REVISION to a model revision with a different label set.
export const ID_TO_LABEL = [
  "O",
  "B-PERSON_NAME",
  "I-PERSON_NAME",
  "B-ORGANIZATION_NAME",
  "I-ORGANIZATION_NAME",
  "B-PHONE_NUMBER",
  "I-PHONE_NUMBER",
  "B-EMAIL",
  "I-EMAIL",
  "B-ADDRESS",
  "I-ADDRESS",
  "B-MY_NUMBER",
  "I-MY_NUMBER",
  "B-PASSPORT_NUMBER",
  "I-PASSPORT_NUMBER",
  "B-DRIVER_LICENSE",
  "I-DRIVER_LICENSE",
  "B-INSURANCE_NUMBER",
  "I-INSURANCE_NUMBER",
  "B-EMPLOYEE_ID",
  "I-EMPLOYEE_ID",
  "B-STUDENT_ID",
  "I-STUDENT_ID",
  "B-BANK_ACCOUNT",
  "I-BANK_ACCOUNT",
  "B-CREDIT_CARD",
  "I-CREDIT_CARD",
  "B-DATE_OF_BIRTH",
  "I-DATE_OF_BIRTH",
  "B-AGE",
  "I-AGE",
  "B-IP_ADDRESS",
  "I-IP_ADDRESS",
  "B-URL",
  "I-URL",
  "B-USERNAME",
  "I-USERNAME",
] as const;

export const ENTITY_LABELS: Record<string, string> = {
  PERSON_NAME: "氏名",
  ORGANIZATION_NAME: "組織名",
  PHONE_NUMBER: "電話番号",
  EMAIL: "メールアドレス",
  ADDRESS: "住所",
  MY_NUMBER: "マイナンバー",
  PASSPORT_NUMBER: "旅券番号",
  DRIVER_LICENSE: "免許証番号",
  INSURANCE_NUMBER: "保険番号",
  EMPLOYEE_ID: "社員番号",
  STUDENT_ID: "学籍番号",
  BANK_ACCOUNT: "銀行口座",
  CREDIT_CARD: "クレジットカード",
  DATE_OF_BIRTH: "生年月日",
  AGE: "年齢",
  IP_ADDRESS: "IPアドレス",
  URL: "URL",
  USERNAME: "ユーザー名",
};

export const ENTITY_COLORS: Record<string, string> = {
  PERSON_NAME: "sky",
  ORGANIZATION_NAME: "mint",
  PHONE_NUMBER: "coral",
  EMAIL: "violet",
  ADDRESS: "lime",
};

export const EXAMPLES = [
  "山田太郎です。東京都渋谷区神宮前1-2-3に住んでいます。連絡先は090-1234-5678です。",
  "株式会社サンプルの佐藤花子です。メールはhanako.sato@example.jpです。",
  "社員番号A-2048の鈴木一郎さんは、1992年4月18日生まれです。",
];
