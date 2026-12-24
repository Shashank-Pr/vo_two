import type { Bicycle } from './bicycles';
import { urlFor } from './bicycles';
import { publicSiteUrl } from './contact';

/** Canonical production origin, without a trailing slash. */
export const SITE_URL = publicSiteUrl.replace(/\/$/, '');

/** Shared @id for the VO2 Bikes business entity. */
export const BUSINESS_ID = `${SITE_URL}/#business`;

/** Build an absolute URL for schema.org entries. */
export function absoluteUrl(path: string): string {
	return new URL(path, SITE_URL).href;
}

const GENERIC_IMAGE_ALT =
	/^(main image|image|bike image|showing image|showroom image|.*captured in a showroom.*)$/i;

/**
 * Sanity images sometimes carry generic alt text ("main image"). Prefer that
 * when it is descriptive, otherwise fall back to a keyword-rich, useful alt.
 */
export function bikeAlt(bike: Bicycle, index = 0): string {
	const provided = bike.alt?.trim() ?? '';
	const availability = bike.available ? 'used bike for sale in Pune' : 'used bike in Pune';
	const base = `${bike.year} ${bike.name} ${availability}`;

	if (!provided || GENERIC_IMAGE_ALT.test(provided)) {
		return `${base} — photo ${index + 1}`;
	}

	return `${provided} (${bike.year} ${bike.name})`;
}

function specValue(bike: Bicycle, label: string): string | undefined {
	const value = bike.specList?.find((spec) => spec.label.trim().toLowerCase() === label.toLowerCase())?.value.trim();
	return value || undefined;
}

/** Schema.org Product + Offer markup for an individual bike listing. */
export function productSchema(bike: Bicycle): Record<string, unknown> {
	const productUrl = absoluteUrl(`/products/${bike.slug}/`);
	const brand = specValue(bike, 'Brand');
	const size = specValue(bike, 'Size');
	const frame = specValue(bike, 'Frame');
	const image = [bike.image, ...bike.gallery.slice(0, 5)].map((asset) => urlFor(asset).width(1200).url());

	const additionalProperty: Record<string, unknown>[] = [
		{ '@type': 'PropertyValue', name: 'Inspection score', value: `${bike.score}/100` },
		{ '@type': 'PropertyValue', name: 'Model year', value: String(bike.year) },
	];

	if (size) additionalProperty.push({ '@type': 'PropertyValue', name: 'Frame size', value: size });
	if (frame) additionalProperty.push({ '@type': 'PropertyValue', name: 'Frame', value: frame });

	return {
		'@context': 'https://schema.org',
		'@type': 'Product',
		'@id': `${productUrl}#product`,
		name: `${bike.year} ${bike.name}`,
		description: bike.description,
		url: productUrl,
		image,
		sku: bike.slug,
		itemCondition: 'https://schema.org/UsedCondition',
		...(brand ? { brand: { '@type': 'Brand', name: brand } } : {}),
		additionalProperty,
		offers: {
			'@type': 'Offer',
			'@id': `${productUrl}#offer`,
			url: productUrl,
			priceCurrency: 'INR',
			price: bike.price,
			availability: bike.available ? 'https://schema.org/InStock' : 'https://schema.org/SoldOut',
			itemCondition: 'https://schema.org/UsedCondition',
			seller: {
				'@type': 'Organization',
				'@id': BUSINESS_ID,
				name: 'VO2 Bikes',
			},
			availableAtOrFrom: {
				'@type': 'Place',
				name: 'VO2 Bikes, Pune',
				address: {
					'@type': 'PostalAddress',
					addressLocality: 'Pune',
					addressRegion: 'Maharashtra',
					addressCountry: 'IN',
				},
			},
			shippingDetails: {
				'@type': 'OfferShippingDetails',
				shippingDestination: {
					'@type': 'DefinedRegion',
					addressCountry: 'IN',
				},
			},
		},
	};
}

/** Breadcrumb markup shared by all product detail pages. */
export function bikeBreadcrumbSchema(bike: Bicycle): Record<string, unknown> {
	const productUrl = absoluteUrl(`/products/${bike.slug}/`);

	return {
		'@context': 'https://schema.org',
		'@type': 'BreadcrumbList',
		itemListElement: [
			{
				'@type': 'ListItem',
				position: 1,
				name: 'Used bikes in Pune',
				item: absoluteUrl('/'),
			},
			{
				'@type': 'ListItem',
				position: 2,
				name: `${bike.year} ${bike.name}`,
				item: productUrl,
			},
		],
	};
}

/** FAQPage markup for the visible FAQ section. */
export function faqSchema(faqs: Array<{ question: string; answer: string }>): Record<string, unknown> {
	return {
		'@context': 'https://schema.org',
		'@type': 'FAQPage',
		mainEntity: faqs.map((faq) => ({
			'@type': 'Question',
			name: faq.question,
			acceptedAnswer: {
				'@type': 'Answer',
				text: faq.answer,
			},
		})),
	};
}

/** ItemList markup for the used-bike collection on the homepage. */
export function bikeListSchema(bicycles: Bicycle[]): Record<string, unknown> {
	return {
		'@context': 'https://schema.org',
		'@type': 'ItemList',
		name: 'Used bikes for sale in Pune',
		numberOfItems: bicycles.length,
		itemListElement: bicycles.map((bike, index) => ({
			'@type': 'ListItem',
			position: index + 1,
			name: `${bike.year} ${bike.name}`,
			url: absoluteUrl(`/products/${bike.slug}/`),
		})),
	};
}

interface ServiceSchemaInput {
	name: string;
	description: string;
	serviceType: string;
	path: string;
	areaServed?: Record<string, unknown>[];
}

/** Service markup for the servicing, rental, inspection, selling and coaching pages. */
export function serviceSchema({ name, description, serviceType, path, areaServed }: ServiceSchemaInput): Record<string, unknown> {
	return {
		'@context': 'https://schema.org',
		'@type': 'Service',
		name,
		description,
		serviceType,
		url: absoluteUrl(path),
		provider: {
			'@type': 'BikeStore',
			'@id': BUSINESS_ID,
			name: 'VO2 Bikes',
			url: absoluteUrl('/'),
		},
		areaServed: areaServed ?? [{ '@type': 'City', name: 'Pune' }],
	};
}
