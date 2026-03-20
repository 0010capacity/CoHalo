import type { TFunction } from "i18next";
import type { CompanyTemplateKey } from "./company-templates";

export type CompanyGenreKey =
  | "saas"
  | "ecommerce"
  | "marketplace"
  | "ai_product"
  | "content_media"
  | "consulting"
  | "fintech"
  | "healthcare";

export interface CompanyGenre {
  key: CompanyGenreKey;
  labelKo: string;
  labelEn: string;
  descriptionKo: string;
  descriptionEn: string;
}

export const COMPANY_GENRES: CompanyGenre[] = [
  {
    key: "saas",
    labelKo: "SaaS / B2B 소프트웨어",
    labelEn: "SaaS / B2B Software",
    descriptionKo: "구독 기반의 B2B 소프트웨어 서비스",
    descriptionEn: "Subscription-based B2B software services",
  },
  {
    key: "ecommerce",
    labelKo: "이커머스 / D2C",
    labelEn: "E-commerce / D2C",
    descriptionKo: "직접 상품을 판매하는 온라인 스토어",
    descriptionEn: "Online stores selling products directly",
  },
  {
    key: "marketplace",
    labelKo: "마켓플레이스 / 플랫폼",
    labelEn: "Marketplace / Platform",
    descriptionKo: "구매자와 판매자를 연결하는 플랫폼",
    descriptionEn: "Platforms connecting buyers and sellers",
  },
  {
    key: "ai_product",
    labelKo: "AI 제품 / ML 서비스",
    labelEn: "AI Product / ML Service",
    descriptionKo: "인공지능과 머신러닝 기반 제품",
    descriptionEn: "AI and machine learning based products",
  },
  {
    key: "content_media",
    labelKo: "콘텐츠 / 미디어",
    labelEn: "Content / Media",
    descriptionKo: "콘텐츠 제작 및 미디어 서비스",
    descriptionEn: "Content creation and media services",
  },
  {
    key: "consulting",
    labelKo: "컨설팅 / 에이전시",
    labelEn: "Consulting / Agency",
    descriptionKo: "전문 서비스 및 컨설팅 비즈니스",
    descriptionEn: "Professional services and consulting",
  },
  {
    key: "fintech",
    labelKo: "핀테크 / 금융서비스",
    labelEn: "Fintech / Financial Services",
    descriptionKo: "금융 기술 및 결제 서비스",
    descriptionEn: "Financial technology and payment services",
  },
  {
    key: "healthcare",
    labelKo: "헬스케어 / 바이오",
    labelEn: "Healthcare / Bio",
    descriptionKo: "의료, 건강, 바이오 기술 분야",
    descriptionEn: "Medical, health, and biotech sectors",
  },
];

/**
 * Get genre config by key
 */
export function getCompanyGenre(key: CompanyGenreKey): CompanyGenre | undefined {
  return COMPANY_GENRES.find((g) => g.key === key);
}

/**
 * Get goal template for a specific genre
 */
export function getGenreGoalTemplate(
  t: TFunction,
  genreKey: CompanyGenreKey,
  context: { companyName: string }
): string {
  const { companyName } = context;

  const goalTemplates: Record<CompanyGenreKey, string> = {
    saas: `${companyName}을(를) 성장시켜 핵심 가치를 제공하는 SaaS 제품을 구축하고, 초기 사용자를 확보하여 제품-시장 적합성(Product-Market Fit)을 찾는다.`,
    ecommerce: `${companyName}을(를) 통해 매출을 창출하는 온라인 스토어를 구축하고, 고객 경험을 최적화하여 반복 구매율을 높인다.`,
    marketplace: `${companyName}을(를) 성장시켜 구매자와 판매자를 연결하는 플랫폼을 구축하고, 양측 네트워크 효과를 창출한다.`,
    ai_product: `${companyName}을(를) 통해 실질적인 가치를 제공하는 AI 기반 제품을 개발하고, 핵심 알고리즘과 사용자 경험을 최적화한다.`,
    content_media: `${companyName}을(를) 통해 고품질 콘텐츠를 제작하고, 타겟 오디언스를 확보하여 수익화 모델을 구축한다.`,
    consulting: `${companyName}을(를) 통해 전문 지식을 바탕으로 클라이언트에게 가치를 제공하고, 지속 가능한 비즈니스 모델을 구축한다.`,
    fintech: `${companyName}을(를) 통해 혁신적인 금융 서비스를 개발하고, 규제 준수와 사용자 신뢰를 바탕으로 성장한다.`,
    healthcare: `${companyName}을(를) 통해 의료/건강 분야의 문제를 해결하고, 환자 경험과 임상 결과를 개선한다.`,
  };

  return goalTemplates[genreKey];
}

/**
 * Get suggested company templates for a genre
 * Returns template keys that are most suitable for the given genre
 */
export function getSuggestedTemplates(genreKey: CompanyGenreKey): CompanyTemplateKey[] {
  const templateSuggestions: Record<CompanyGenreKey, CompanyTemplateKey[]> = {
    saas: ["engineering_first", "balanced_startup"],
    ecommerce: ["balanced_startup", "assistant_led_ops"],
    marketplace: ["balanced_startup", "engineering_first"],
    ai_product: ["engineering_first", "balanced_startup"],
    content_media: ["balanced_startup"],
    consulting: ["assistant_led_ops", "balanced_startup"],
    fintech: ["engineering_first", "balanced_startup"],
    healthcare: ["engineering_first", "balanced_startup"],
  };

  return templateSuggestions[genreKey] || ["balanced_startup"];
}

/**
 * Get suggested org templates for a genre
 * Returns org template keys that are most suitable for the given genre
 */
export function getSuggestedOrgTemplates(genreKey: CompanyGenreKey): string[] {
  const orgTemplateSuggestions: Record<CompanyGenreKey, string[]> = {
    saas: ["lean_product_team", "engineering_core"],
    ecommerce: ["ops_automation", "full_startup"],
    marketplace: ["full_startup", "lean_product_team"],
    ai_product: ["engineering_core", "research_lab"],
    content_media: ["lean_product_team", "solo_founder"],
    consulting: ["solo_founder", "ops_automation"],
    fintech: ["engineering_core", "full_startup"],
    healthcare: ["research_lab", "engineering_core"],
  };

  return orgTemplateSuggestions[genreKey] || ["solo_founder"];
}
