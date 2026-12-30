import fs from "node:fs";
import path from "node:path";

/**
 * Safely injects active affiliate links (with rel="sponsored noopener") and
 * prepends the FTC Affiliate Disclosure ONLY when an active affiliate partner
 * was actually linked in the article.
 */
export function applyAffiliateLinks(html, affiliatesConfig) {
  const partners = (affiliatesConfig?.partners || []).filter(
    (p) => p.active && p.affiliateUrl && Array.isArray(p.keywords) && p.keywords.length > 0
  );

  if (partners.length === 0) {
    return { html, affiliateCount: 0, linkedPartners: [] };
  }

  let updatedHtml = html;
  const linkedPartners = [];

  for (const partner of partners) {
    let linkedThisPartner = false;
    for (const kw of partner.keywords) {
      if (linkedThisPartner) break;
      const escapedKw = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      // Replace only the first plain-text mention inside a <p> or <td> tag (avoiding headings/existing links/JSON-LD)
      const pattern = new RegExp(`(<(?:p|td|li)[^>]*>[^<]*?)\\b(${escapedKw})\\b`, "i");
      if (pattern.test(updatedHtml)) {
        updatedHtml = updatedHtml.replace(
          pattern,
          `$1<a href="${partner.affiliateUrl}" target="_blank" rel="sponsored noopener noreferrer">$2</a>`
        );
        linkedThisPartner = true;
        linkedPartners.push(partner.name);
      }
    }
  }

  if (linkedPartners.length > 0 && affiliatesConfig.disclosureHtml) {
    if (!updatedHtml.includes("tr-disclosure")) {
      updatedHtml = `${affiliatesConfig.disclosureHtml}\n${updatedHtml}`;
    }
  }

  return {
    html: updatedHtml,
    affiliateCount: linkedPartners.length,
    linkedPartners
  };
}

export function loadAffiliatesConfig(cwd = process.cwd()) {
  const filePath = path.join(cwd, "config", "affiliates.json");
  if (!fs.existsSync(filePath)) return { partners: [], disclosureHtml: "" };
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}
