// ============================================================
// Keekii Platform — Platform Connector Types
// Shared types for all ad platform connectors
// ============================================================

// ── Platform Identifiers ───────────────────────────────────

export type PlatformId =
  | "meta"
  | "google"
  | "tiktok"
  | "linkedin"
  | "snap"
  | "pinterest"
  | "amazon"
  | "ctv"
  | "threads"
  | "shopify"
  | "woocommerce"
  | "hubspot"
  | "salesforce";

export type PlatformStatus = "active" | "expired" | "revoked" | "error" | "rate_limited";

// ── OAuth ──────────────────────────────────────────────────

export interface OAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  scopes: string[];
  authUrl: string;
  tokenUrl: string;
}

export interface OAuthTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  tokenType: string;
  scope: string[];
}

export interface OAuthState {
  state: string;
  tenantId: string;
  platform: PlatformId;
  createdAt: number;
  expiresAt: number;
}

// ── Platform Configuration ─────────────────────────────────

export interface PlatformConfig {
  id: PlatformId;
  name: string;
  apiVersion: string;
  apiBaseUrl: string;
  oauth: OAuthConfig;
  rateLimits: {
    requestsPerSecond: number;
    requestsPerHour: number;
    dailySpendLimit?: number;
  };
  supportsCAPI: boolean;
  supportsOAuth: boolean;
  supportsConversionValue: boolean;
  conversionEvents: string[];
}

// ── Campaign ───────────────────────────────────────────────

export interface PlatformCampaign {
  id: string;
  platformId: PlatformId;
  name: string;
  status: "active" | "paused" | "archived" | "deleted";
  objective: string;
  dailyBudget: number;
  lifetimeBudget?: number;
  bidStrategy?: string;
  targeting?: Record<string, unknown>;
  creative?: PlatformCreative[];
  startTime?: string;
  endTime?: string;
  createdAt: string;
  updatedAt: string;
}

// An ad set / ad group / ad squad — the level at which bids actually live on
// every ad platform. Bidding decisions are applied here, never to campaign
// daily budgets.
export interface AdSet {
  id: string;
  campaignId: string;
  name: string;
  status: string;
  bidAmount?: number;   // account currency (dollars)
  dailyBudget?: number; // account currency (dollars)
}

export interface PlatformCampaignMetrics {
  campaignId: string;
  platformId: PlatformId;
  impressions: number;
  clicks: number;
  conversions: number;
  conversionValue: number;
  spend: number;
  revenue: number;
  roas: number;
  cpc: number;
  cpm: number;
  ctr: number;
  conversionRate: number;
  frequency: number;
  reach: number;
  period: { start: string; end: string };
}

// ── Creative ───────────────────────────────────────────────

export interface PlatformCreative {
  id: string;
  name: string;
  type: "image" | "video" | "carousel" | "text" | "collection";
  status: "active" | "paused" | "archived";
  thumbnailUrl?: string;
  title?: string;
  body?: string;
  callToAction?: string;
  linkUrl?: string;
}

// ── Ad Creatives (Marketing API) ────────────────────────────

export type AdCreativeStatus = "ACTIVE" | "PAUSED" | "UNUSED" | "DELETED";

export interface AdCreative {
  id: string;
  name: string;
  objectType: "AD_SET" | "AD";
  objectId: string;
  status: AdCreativeStatus;
  createdTime?: string;
  updatedTime?: string;
}

export interface AdCreativeParams {
  name: string;
  objectType: "AD_SET" | "AD";
  objectId: string;
  status?: AdCreativeStatus;
}

export interface AdCreativeUpdate {
  name?: string;
  status?: AdCreativeStatus;
}

// ── Create / delete campaign, ad set, ad ───────────────────

export interface CampaignCreateParams {
  name: string;
  objective?: string;
  dailyBudget?: number;
  lifetimeBudget?: number;
  bidStrategy?: string;
  targeting?: Record<string, unknown>;
  startTime?: string;
  endTime?: string;
}

export interface AdSetCreateParams {
  name: string;
  dailyBudget?: number;
  bidStrategy?: string;
  targeting?: Record<string, unknown>;
}

export interface AdCreateParams {
  name?: string;
  creativeIds?: string[];
}

// ── Flexible Insights (Marketing API) ───────────────────────

export interface MetaInsightsRequest {
  objectType: "campaign" | "adset" | "ad" | "adaccount" | "product" | "dataset";
  objectId?: string;
  datePreset?: string;
  since?: string;
  until?: string;
  fields?: string[];
  breakdowns?: string[];
  timeIncrement?: number;
  level?: string;
}

export interface MetaInsightsResult {
  data: Array<Record<string, unknown>>;
  paging?: Record<string, unknown>;
  taskId?: string;
}

export interface MetaInsightsTask {
  task_id: string;
  status: string;
}

// ── Product catalog, product sets, products ─────────────────

export interface ProductCatalog {
  id: string;
  name: string;
  category?: string;
}

export interface ProductSet {
  id: string;
  name: string;
  product_count?: number;
}

export interface Product {
  id: string;
  name: string;
  sku?: string;
}

export interface ProductCatalogParams {
  name: string;
}

export interface ProductSetParams {
  name: string;
}

export interface ProductParams {
  name: string;
}

// ── Datasets ────────────────────────────────────────────────

export interface Dataset {
  id: string;
  name: string;
}

export interface DatasetParams {
  name: string;
}

export interface DatasetUser {
  email?: string;
  phone?: string;
  external_id?: string;
}

// ── Meta Ads / Media Assets ───────────────────────────────

export interface MetaAd {
  id: string;
  name: string;
  status: string;
  adSetId?: string;
  creativeId?: string;
  createdTime?: string;
  updatedTime?: string;
}

export interface MetaAdImage {
  hash: string;
  url?: string;
}

export interface MetaAdVideo {
  id: string;
}

export interface MetaInsightsReportStatus {
  reportRunId: string;
  status: string;
  percentComplete: number;
  isRunning: boolean;
}

// ── Conversion Event (CAPI) ────────────────────────────────

export interface ConversionEvent {
  eventName: string;
  eventTime: number;
  userData: ConversionUserData;
  customData: ConversionCustomData;
  consent: ConversionConsent;
}

export interface ConversionUserData {
  email?: string;
  phone?: string;
  externalId?: string;
  ipAddress?: string;
  userAgent?: string;
  clickId?: string;
  fbc?: string;    // Meta click ID
  fbp?: string;    // Meta browser ID
  gbraid?: string; // Google click ID
  wbraid?: string; // Google web click ID
  ttclid?: string; // TikTok click ID
  lapid?: string;  // LinkedIn ad ID
  snapClickId?: string;
  pinterestClickId?: string;
}

export interface ConversionCustomData {
  currency: string;
  value: number;
  orderId?: string;
  productId?: string;
  productCategory?: string;
  numberOfItems?: number;
  contentName?: string;
  contentIds?: string[];
  predictedLtv90d?: number;
  ltvSegment?: "high" | "mid" | "low" | "churn_risk";
  bidMultiplier?: number;
  content_type?: string;
}

export interface ConversionConsent {
  gdpr?: boolean;
  ccpa?: boolean;
  gpc?: boolean;
}

export interface ConversionDeliveryResult {
  platform: PlatformId;
  success: boolean;
  eventId?: string;
  latencyMs: number;
  error?: string;
  httpStatus?: number;
}

// ── Ad Spend ───────────────────────────────────────────────

export interface AdSpendData {
  platform: PlatformId;
  accountId: string;
  campaignId?: string;
  amount: number;
  currency: string;
  timestamp: string;
  description?: string;
}

// ── Webhook ────────────────────────────────────────────────

export interface PlatformWebhook {
  platform: PlatformId;
  eventType: string;
  eventId: string;
  timestamp: number;
  data: Record<string, unknown>;
  signature?: string;
}

// ── API Response Wrapper ───────────────────────────────────

export interface PlatformApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  httpStatus?: number;
  rateLimitRemaining?: number;
  rateLimitReset?: number;
  requestId?: string;
  latencyMs: number;
}

// ── Connector Interface ────────────────────────────────────

export interface IPlatformConnector {
  readonly platformId: PlatformId;
  readonly config: PlatformConfig;

  // OAuth (with PKCE support)
  generateOAuthUrl(tenantId: string): Promise<{ url: string; state: string; codeVerifier: string }>;
  handleCallback(code: string, state: string, codeVerifier?: string): Promise<OAuthTokens>;
  refreshToken(refreshToken: string): Promise<OAuthTokens>;
  validateToken(accessToken: string): Promise<boolean>;

  // Account
  getAccountInfo(accessToken: string): Promise<PlatformApiResponse<AccountInfo>>;

  // Campaigns
  listCampaigns(accessToken: string, accountId: string): Promise<PlatformApiResponse<PlatformCampaign[]>>;
  getCampaign(accessToken: string, campaignId: string): Promise<PlatformApiResponse<PlatformCampaign>>;
  getCampaignMetrics(accessToken: string, campaignId: string, dateRange: { start: string; end: string }): Promise<PlatformApiResponse<PlatformCampaignMetrics>>;

  // CAPI
  sendConversion(accessToken: string, event: ConversionEvent): Promise<ConversionDeliveryResult>;
  sendConversionBatch?(accessToken: string, events: ConversionEvent[]): Promise<ConversionDeliveryResult[]>;

  // Campaign Write Operations
  pauseCampaign?(accessToken: string, campaignId: string): Promise<PlatformApiResponse<unknown>>;
  resumeCampaign?(accessToken: string, campaignId: string): Promise<PlatformApiResponse<unknown>>;
  setBid?(accessToken: string, adGroupId: string, bidAmount: number): Promise<PlatformApiResponse<unknown>>;
  updateCampaign?(accessToken: string, campaignId: string, updates: { dailyBudget?: number; status?: string; name?: string }): Promise<PlatformApiResponse<unknown>>;

  // Ad-set level operations — where bidding decisions are actually applied.
  // Bids belong to ad sets/ad groups, NOT campaign daily budgets.
  getAdSets?(accessToken: string, campaignId: string): Promise<PlatformApiResponse<AdSet[]>>;
  updateAdSet?(accessToken: string, adSetId: string, updates: { bidAmount?: number; dailyBudget?: number; status?: string }): Promise<PlatformApiResponse<unknown>>;

  // Audience Operations
  createCustomAudience?(accessToken: string, params: { name: string; users?: unknown }): Promise<PlatformApiResponse<unknown>>;
  addToCustomAudience?(accessToken: string, audienceId: string, users: unknown): Promise<PlatformApiResponse<unknown>>;

  // Ad Creatives (Marketing API)
  listAdCreatives?(accessToken: string, accountId: string): Promise<PlatformApiResponse<AdCreative[]>>;
  listAdSetAdCreatives?(accessToken: string, adSetId: string): Promise<PlatformApiResponse<AdCreative[]>>;
  getAdCreative?(accessToken: string, creativeId: string): Promise<PlatformApiResponse<AdCreative>>;
  createAdCreative?(accessToken: string, params: AdCreativeParams): Promise<PlatformApiResponse<AdCreative>>;
  updateAdCreative?(accessToken: string, creativeId: string, updates: AdCreativeUpdate): Promise<PlatformApiResponse<AdCreative>>;
  deleteAdCreative?(accessToken: string, creativeId: string): Promise<PlatformApiResponse<unknown>>;

  // Create / delete campaign, ad set, ad
  createCampaign?(accessToken: string, params: CampaignCreateParams): Promise<PlatformApiResponse<PlatformCampaign>>;
  deleteCampaign?(accessToken: string, campaignId: string): Promise<PlatformApiResponse<unknown>>;
  createAdSet?(accessToken: string, campaignId: string, params: AdSetCreateParams): Promise<PlatformApiResponse<AdSet>>;
  deleteAdSet?(accessToken: string, adSetId: string): Promise<PlatformApiResponse<unknown>>;
  listAds?(accessToken: string, adSetId: string): Promise<PlatformApiResponse<MetaAd[]>>;
  getAd?(accessToken: string, adId: string): Promise<PlatformApiResponse<MetaAd>>;
  createAd?(accessToken: string, params: AdCreateParams & { adSetId: string }): Promise<PlatformApiResponse<unknown>>;
  updateAd?(accessToken: string, adId: string, updates: { name?: string; status?: "ACTIVE" | "PAUSED" }): Promise<PlatformApiResponse<MetaAd>>;
  deleteAd?(accessToken: string, adId: string): Promise<PlatformApiResponse<unknown>>;
  deleteCustomAudience?(accessToken: string, audienceId: string): Promise<PlatformApiResponse<unknown>>;

  // Ad media assets
  uploadAdImage?(accessToken: string, accountId: string, image: { data: Buffer; filename: string }): Promise<PlatformApiResponse<MetaAdImage>>;
  uploadAdVideoFromUrl?(accessToken: string, accountId: string, video: { fileUrl: string; title?: string }): Promise<PlatformApiResponse<MetaAdVideo>>;

  // Flexible Insights (Marketing API)
  getFlexibleInsights?(accessToken: string, request: MetaInsightsRequest): Promise<PlatformApiResponse<MetaInsightsResult>>;
  requestInsightsReport?(accessToken: string, request: MetaInsightsRequest): Promise<PlatformApiResponse<MetaInsightsTask>>;
  getInsightsReport?(accessToken: string, reportRunId: string): Promise<PlatformApiResponse<MetaInsightsResult>>;
  getInsightsReportStatus?(accessToken: string, reportRunId: string): Promise<PlatformApiResponse<MetaInsightsReportStatus>>;

  // Product catalog / products
  listProductCatalogs?(accessToken: string, accountId: string): Promise<PlatformApiResponse<ProductCatalog[]>>;
  createProductCatalog?(accessToken: string, params: ProductCatalogParams): Promise<PlatformApiResponse<ProductCatalog>>;
  getProductCatalog?(accessToken: string, catalogId: string): Promise<PlatformApiResponse<ProductCatalog>>;
  updateProductCatalog?(accessToken: string, catalogId: string, updates: { name?: string }): Promise<PlatformApiResponse<ProductCatalog>>;
  deleteProductCatalog?(accessToken: string, catalogId: string): Promise<PlatformApiResponse<unknown>>;
  listProductSets?(accessToken: string, catalogId: string): Promise<PlatformApiResponse<ProductSet[]>>;
  createProductSet?(accessToken: string, catalogId: string, params: ProductSetParams): Promise<PlatformApiResponse<ProductSet>>;
  deleteProductSet?(accessToken: string, productSetId: string): Promise<PlatformApiResponse<unknown>>;
  listProducts?(accessToken: string, catalogId: string): Promise<PlatformApiResponse<Product[]>>;
  createProduct?(accessToken: string, catalogId: string, params: ProductParams): Promise<PlatformApiResponse<Product>>;
  deleteProduct?(accessToken: string, productId: string): Promise<PlatformApiResponse<unknown>>;

  // Datasets
  listDatasets?(accessToken: string, accountId: string): Promise<PlatformApiResponse<Dataset[]>>;
  createDataset?(accessToken: string, params: DatasetParams): Promise<PlatformApiResponse<Dataset>>;
  getDataset?(accessToken: string, datasetId: string): Promise<PlatformApiResponse<Dataset>>;
  updateDataset?(accessToken: string, datasetId: string, updates: { name?: string }): Promise<PlatformApiResponse<Dataset>>;
  deleteDataset?(accessToken: string, datasetId: string): Promise<PlatformApiResponse<unknown>>;
  setDatasetAccess?(accessToken: string, accountId: string, datasetIds: string[]): Promise<PlatformApiResponse<unknown>>;
  assignUsersToDataset?(accessToken: string, datasetId: string, users: DatasetUser[]): Promise<PlatformApiResponse<unknown>>;

  // Webhooks
  verifyWebhookSignature?(payload: string, signature: string, secret: string): boolean;
  parseWebhookPayload?(body: unknown): PlatformWebhook;
}

export interface AccountInfo {
  id: string;
  name: string;
  email?: string;
  currency?: string;
  timezone?: string;
  businessId?: string;
  pixelId?: string;
  config: Record<string, unknown>;
}
