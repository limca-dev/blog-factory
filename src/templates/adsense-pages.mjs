import { escapeHtml } from "../utils/slug.mjs";

/**
 * Generates the 5 mandatory English compliance pages required by Google AdSense
 * (About Us, Contact Us, Privacy Policy with DoubleClick DART/GDPR/CCPA,
 * Terms of Service, and Editorial & Affiliate Policy).
 */
export function buildMandatoryAdSensePages(blogConfig) {
  const brand = escapeHtml(blogConfig.brandName);
  const siteUrl = escapeHtml(blogConfig.siteUrl);
  const email = escapeHtml(blogConfig.editorialPersona?.contactEmail || "contact@example.com");
  const editor = escapeHtml(blogConfig.editorialPersona?.leadEditor || "Editorial Team");
  const bio = escapeHtml(blogConfig.editorialPersona?.bio || "");
  const year = new Date().getFullYear();

  return [
    {
      title: "About Us",
      content: `<p><strong>${brand}</strong> is an independent technology and software publication built for individuals, freelancers, and small business teams across the United States, United Kingdom, Canada, and Australia.</p>
<h2>What We Publish</h2>
<ul>
  <li><strong>Troubleshooting &amp; Fixes:</strong> Clear, step-by-step resolutions for common Windows, browser, networking, and cloud application errors.</li>
  <li><strong>AI &amp; SaaS Comparisons:</strong> Side-by-side pricing breakdowns, free-tier limits, and practical software alternatives.</li>
  <li><strong>How-To &amp; Productivity Guides:</strong> Actionable workflows that save hours without requiring expensive enterprise stacks.</li>
</ul>
<h2>Editorial Leadership</h2>
<p>Our editorial lab is led by <strong>${editor}</strong>. ${bio}</p>
<p>Have a correction or a software topic you want tested? Reach out via our <a href="/p/contact-us.html">Contact page</a>.</p>`
    },
    {
      title: "Contact Us",
      content: `<p>We welcome technical corrections, software update notices, partnership inquiries, and reader feedback for <strong>${brand}</strong>.</p>
<h2>How to Reach Our Editorial Team</h2>
<ul>
  <li><strong>Editorial &amp; Corrections:</strong> <a href="mailto:${email}">${email}</a></li>
  <li><strong>Response Window:</strong> We review reader inquiries Monday through Friday and typically respond within 2 business days.</li>
</ul>
<p>When reporting a software error or outdated pricing tier, please include the article URL and the exact version number so we can verify and update the guide promptly.</p>`
    },
    {
      title: "Privacy Policy",
      content: `<p>Effective Date: January 1, ${year}. This Privacy Policy explains how <strong>${brand}</strong> (${siteUrl}) collects, uses, and safeguards information when you visit our website.</p>
<h2>1. Information We Collect</h2>
<p>Like most standard websites, our hosting platform (Google Blogger) automatically collects non-personally identifiable log data including browser type, referring page, country-level location, and timestamps to maintain site reliability and measure readership.</p>
<h2>2. Google AdSense &amp; Third-Party Advertising Cookies</h2>
<p>We use <strong>Google AdSense</strong> and third-party vendors to serve advertisements when you visit ${brand}:</p>
<ul>
  <li>Third-party vendors, including Google, use cookies to serve ads based on a user's prior visits to this website or other websites.</li>
  <li>Google's use of advertising cookies enables it and its partners to serve ads to you based on your visit to this site and/or other sites on the Internet.</li>
  <li>You may opt out of personalized advertising by visiting <a href="https://www.google.com/settings/ads" target="_blank" rel="noopener noreferrer">Google Ads Settings</a> or <a href="https://www.aboutads.info/choices/" target="_blank" rel="noopener noreferrer">www.aboutads.info</a>.</li>
</ul>
<h2>3. GDPR (EEA/UK) and CCPA/CPRA (California) Rights</h2>
<p>Visitors located in the European Economic Area, United Kingdom, or California have the right to request access to, correction of, or deletion of personal data, and to opt out of personalized ad cookies at any time via browser settings or our consent banner.</p>
<h2>4. Contact</h2>
<p>For privacy inquiries, email <a href="mailto:${email}">${email}</a>.</p>`
    },
    {
      title: "Terms of Service",
      content: `<p>By accessing <strong>${brand}</strong> (${siteUrl}), you agree to be bound by these Terms of Service.</p>
<h2>1. Informational &amp; Technical Disclaimer</h2>
<p>All troubleshooting instructions, command snippets, and software comparisons on ${brand} are provided for educational and informational purposes. Always back up critical files before modifying system settings, Windows Registry keys, or cloud configurations.</p>
<h2>2. Intellectual Property</h2>
<p>Unless otherwise noted, all written guides, comparison tables, and custom cover graphics published on ${brand} are the property of ${brand} and may not be republished in bulk without prior written permission.</p>
<h2>3. External Links</h2>
<p>Our guides link to official software vendors and third-party documentation. We are not responsible for the content, uptime, or pricing changes of external websites.</p>`
    },
    {
      title: "Editorial Policy",
      content: `<p>At <strong>${brand}</strong>, reader trust comes first. This policy explains how we research, review, and monetize our content.</p>
<h2>1. Research &amp; Verification</h2>
<p>We verify pricing tiers, free-plan limits, and troubleshooting steps against official documentation and reproducible workflows. When software vendors change pricing or deprecate features, we update the affected guides.</p>
<h2>2. Advertising &amp; Affiliate Disclosure (FTC Compliance)</h2>
<p>${brand} is supported by display advertising (such as Google AdSense) and may include affiliate links to software tools we evaluate. Whenever an article contains an affiliate link, we clearly mark it with an editorial disclosure at the top of the page and use <code>rel="sponsored"</code> attributes. Affiliate partnerships never dictate our comparison scores or recommendations.</p>`
    }
  ];
}
