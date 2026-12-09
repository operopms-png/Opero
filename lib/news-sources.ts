// Real Estate Intelligence → Market news: the publishers and agencies followed for a country, over and above the general news search.
// Jamaica starts with ten. A source with a website is searched for property stories (site search on Google News and Bing News);
// a source with a feed is also read directly. A source with no website yet is listed and says so; its stories still come through
// the newspapers and the Jamaica Information Service, which report on it.
export type Source = {
  name: string
  kind: 'News' | 'Official' | 'Market'
  about: string
  site: string | null      // domain used for the site search, e.g. 'jamaica-gleaner.com'; null until its address is confirmed
  url: string | null       // the page a person opens to visit it
  terms: string            // search words that make a story relevant to property investing
  feed?: string            // a direct RSS feed, when one exists
}
const PROPERTY = 'property OR housing OR "real estate" OR rent OR mortgage OR construction OR land'

export const STARTER_SOURCES: Record<string, Source[]> = {
  Jamaica: [
    { name: 'The Jamaica Gleaner', kind: 'News', about: 'Property prices, housing developments, mortgages, investment and construction', site: 'jamaica-gleaner.com', url: 'https://jamaica-gleaner.com', terms: PROPERTY },
    { name: 'Jamaica Observer', kind: 'News', about: 'Real estate industry news, developers, housing and property investment', site: 'jamaicaobserver.com', url: 'https://www.jamaicaobserver.com', terms: PROPERTY },
    { name: 'Jamaica Homes', kind: 'News', about: 'Property investment, rental markets, development projects and housing analysis', site: null, url: null, terms: PROPERTY },
    { name: 'National Housing Trust', kind: 'Official', about: 'Housing schemes, affordable housing projects, financing and government developments', site: 'nht.gov.jm', url: 'https://www.nht.gov.jm/latest-news', terms: 'housing OR mortgage OR "home loan" OR NHT OR "housing scheme" OR contributors' },
    { name: 'Bank of Jamaica', kind: 'Official', about: 'Interest rates, economic conditions, financial stability and the housing market', site: 'boj.org.jm', url: 'https://boj.org.jm/boj-news-2/', terms: '"interest rate" OR mortgage OR housing OR inflation OR "financial stability" OR "exchange rate"' },
    { name: 'Realtors Association of Jamaica', kind: 'Market', about: 'Industry developments, property transactions, market activity and realtor updates', site: null, url: null, terms: PROPERTY },
    { name: 'Real Estate Board', kind: 'Official', about: 'Regulation, licensing, property industry standards and consumer protection', site: 'realestateboard.gov.jm', url: 'https://www.realestateboard.gov.jm', terms: 'real estate OR realtor OR dealer OR licence OR property OR "consumer protection"' },
    { name: 'Jamaica Information Service', kind: 'Official', about: 'Government announcements on infrastructure, housing, planning and national development', site: 'jis.gov.jm', url: 'https://jis.gov.jm', terms: PROPERTY, feed: 'https://jis.gov.jm/feed/' },
    { name: 'Jamaica Stock Exchange', kind: 'Market', about: 'Listed property companies, real estate investment trusts and corporate announcements', site: 'jamstockex.com', url: 'https://www.jamstockex.com', terms: '"real estate" OR REIT OR property OR housing OR "real estate investment trust"' },
    { name: 'Planning Institute of Jamaica', kind: 'Official', about: 'Construction, economic growth, population trends, infrastructure and development research', site: 'pioj.gov.jm', url: 'https://www.pioj.gov.jm/news', terms: 'housing OR construction OR property OR "real estate" OR "economic growth" OR infrastructure' },
  ],
}
export const sourcesFor = (country: string): Source[] => STARTER_SOURCES[country] ?? []

// A story from a direct feed counts only if it is about property, housing, land or money for them.
export const PROPERTY_WORDS = /\b(housing|real estate|property|properties|land|mortgage|rent|rental|tenan\w*|landlord|construction|building|planning|apartment|condo\w*|realtor\w*|NHT|interest rate|development)\b/i
