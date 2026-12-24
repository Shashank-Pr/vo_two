import { defineQuery } from 'groq';
import { createImageUrlBuilder, type SanityImageSource } from '@sanity/image-url';
import { sanityClient } from 'sanity:client';

const { projectId, dataset } = sanityClient.config();
const builder = createImageUrlBuilder({ projectId, dataset });

/**
 * Build an optimized Sanity CDN URL for an image source returned by the
 * queries below. Applies stored hotspot/crop data when present.
 * @example urlFor(bike.image).width(900).height(700).fit('crop').url()
 */
export const urlFor = (source: SanityImageSource) => builder.image(source);

interface InspectionCheckRecord {
	key: string;
	title: string;
	criteria: string[];
}

interface InspectionCheckpointRecord {
	checkpointKey?: string;
	label: string;
	maxPoints: number;
	score: number;
	status?: 'not_inspected' | 'inspected' | 'not_applicable';
	remarks?: string;
	naReason?: string;
}

interface InspectionScoreRecord {
	points: number;
	notes?: string;
	checkpoints?: InspectionCheckpointRecord[];
	area: InspectionCheckRecord | null;
}

interface SpecItemRecord {
	label: string;
	value: string;
}

interface SanityBicycleRecord {
	slug: string;
	name: string;
	/** Hidden rank managed by drag-and-drop ordering in Sanity Studio. */
	orderRank?: string;
	year: number;
	/** Original/new-bike price, shown struck through beside our price. */
	newBikePrice?: number;
	price: number;
	image: SanityImageSource;
	alt: string;
	available: boolean;
	/** May be absent on older documents; treated as rentable when missing. */
	isRentable?: boolean;
	gallery: SanityImageSource[];
	/** Every listed spec (size, weight, components…); absent on older documents. */
	specList?: SpecItemRecord[];
	description: string;
	inspectionScores: InspectionScoreRecord[];
}

export interface Bicycle extends SanityBicycleRecord {
	isRentable: boolean;
	checks: Array<{
		key: string;
		name: string;
		max: number;
		score: number;
		notes?: string;
		criteria: string[];
		checkpoints: Array<{
			key: string;
			label: string;
			maxPoints: number;
			score: number;
			status: 'not_inspected' | 'inspected' | 'not_applicable';
			remarks?: string;
			naReason?: string;
		}>;
		inspectedCount: number;
		checkpointCount: number;
	}>;
	score: number;
	inspectedCheckpointCount: number;
	totalCheckpointCount: number;
	newBikePriceLabel?: string;
	priceLabel: string;
}

interface InspectionStandardRecord {
	areas: Array<{ maxPoints: number; area: InspectionCheckRecord | null }>;
}

const BICYCLES_QUERY = defineQuery(`
	*[_type == "bicycle"] | order(coalesce(orderRank, "zzzzzzzzzz") asc, name asc) {
		"slug": slug,
		name,
		orderRank,
		year,
		newBikePrice,
		price,
		image { asset, hotspot, crop },
		alt,
		available,
		isRentable,
		gallery[]{ asset, hotspot, crop },
		specList[]{ label, value },
		description,
		inspectionScores[]{
			points,
			notes,
			checkpoints[]{ checkpointKey, label, maxPoints, score, status, remarks, naReason },
			"area": area->{key, title, maxPoints, criteria}
		}
	}
`);

const INSPECTION_AREAS_QUERY = defineQuery(`
	*[_type == "inspectionStandard" && _id == "inspectionStandard"][0]{
		areas[]{
			maxPoints,
			"area": area->{key, title, criteria}
		}
	}
`);


const formatPrice = (price: number) =>
	new Intl.NumberFormat('en-IN', {
		style: 'currency',
		currency: 'INR',
		maximumFractionDigits: 0,
	}).format(price);

/** Canonical 20-checkpoint template (mirrors sanity_cms/schemaTypes/inspectionTemplate.ts). */
const CHECKPOINT_TEMPLATE: Record<string, Array<{ key: string; label: string }>> = {
	'frame-fork': [
		{ key: 'frame-structural-damage', label: 'Frame cracks, dents and structural damage' },
		{ key: 'frame-alignment-condition', label: 'Frame alignment and overall condition' },
		{ key: 'frame-welds-joints', label: 'Welds, joints and connection points' },
		{ key: 'fork-blades-crown-steerer', label: 'Fork blades, crown and steerer condition' },
		{ key: 'headset-frame-interfaces', label: 'Headset and frame interfaces' },
	],
	'wheels-tyres': [
		{ key: 'rim-condition-wheel-trueness', label: 'Rim condition and wheel trueness' },
		{ key: 'spoke-condition-tension', label: 'Spoke condition and tension' },
		{ key: 'hub-bearings-axle-freehub', label: 'Hub bearings, axle and freehub condition' },
		{ key: 'tyre-condition-wear-pressure', label: 'Tyre condition, wear and pressure' },
	],
	drivetrain: [
		{ key: 'chain-wear-condition', label: 'Chain wear and condition' },
		{ key: 'cassette-chainring-wear', label: 'Cassette and chainring wear' },
		{ key: 'gear-shifting-derailleur', label: 'Gear shifting and derailleur condition' },
		{ key: 'crankset-bottom-bracket-pedals', label: 'Crankset, bottom bracket and pedal condition' },
	],
	braking: [
		{ key: 'brake-pads-rotor-surface', label: 'Brake pads and rotor / braking surface' },
		{ key: 'brake-levers-cables-calipers', label: 'Brake levers, cables / hydraulic lines and calipers' },
		{ key: 'brake-performance-responsiveness', label: 'Brake performance and responsiveness' },
	],
	'cockpit-fit': [
		{ key: 'handlebar-stem-grips', label: 'Handlebar, stem and grips / bar tape' },
		{ key: 'seatpost-saddle-hardware', label: 'Seatpost, saddle and adjustment hardware' },
	],
	'ride-test-records': [
		{ key: 'ride-test-handling', label: 'Ride test: handling, noises, shifting and braking under load' },
		{ key: 'ownership-serial-documentation', label: 'Ownership details, frame serial number and documentation verification' },
	],
};

/* TEMPORARY localhost preview data: only used by `astro dev`, never in production builds. */
const LOCAL_PREVIEW_SCORES: Record<string, Record<string, number>> = {
	'Trek_Domane_AL3_Gen3-3': {
		'frame-alignment-condition': 3,
	},
	'Trek_Domane_AL_2-1': {
		'tyre-condition-wear-pressure': 3,
		'gear-shifting-derailleur': 4,
		'brake-pads-rotor-surface': 4,
	},
	'Cannondale_CAAD_Optimo-1': {
		'rim-condition-wheel-trueness': 4,
		'gear-shifting-derailleur': 4,
		'brake-performance-responsiveness': 4,
	},
};

const applyLocalPreviewScores = (bike: SanityBicycleRecord): SanityBicycleRecord => {
	const scores = LOCAL_PREVIEW_SCORES[bike.slug];
	if (!import.meta.env.DEV || !scores) return bike;
	return {
		...bike,
		inspectionScores: bike.inspectionScores.map((entry) => {
			const template = CHECKPOINT_TEMPLATE[entry.area?.key ?? ''];
			if (!template) return entry;
			const checkpoints = template.map((item) => ({
				checkpointKey: item.key,
				label: item.label,
				maxPoints: 5,
				score: scores[item.key] ?? 5,
				status: 'inspected' as const,
			}));
			return {
				...entry,
				points: checkpoints.reduce((total, item) => total + item.score, 0),
				checkpoints,
			};
		}),
	};
};

/** Matches the GROQ fallback so bikes without a rank stay after ranked bikes. */
const MISSING_ORDER_RANK = 'zzzzzzzzzz';

/** CMS-controlled listing order from the Studio's drag-and-drop Bicycles list. */
export const compareBicycles = (a: Bicycle, b: Bicycle): number =>
	(a.orderRank ?? MISSING_ORDER_RANK).localeCompare(b.orderRank ?? MISSING_ORDER_RANK) ||
	a.name.localeCompare(b.name);

/**
 * Embed a Sanity image as a data URL so canvas-generated share graphics can use it.
 * Sanity rejects cross-origin image requests (and therefore tainted canvases), so
 * the image is fetched at build time instead of in the browser.
 */
export async function imageDataUrl(url: string): Promise<string> {
	try {
		const response = await fetch(url);
		if (!response.ok) return '';
		const bytes = new Uint8Array(await response.arrayBuffer());
		let binary = '';
		for (let index = 0; index < bytes.length; index += 0x8000) {
			binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
		}
		const mime = response.headers.get('content-type') || 'image/webp';
		return `data:${mime};base64,${btoa(binary)}`;
	} catch {
		return '';
	}
}

/** The compact spec set used on social share graphics. */
export function shortSpecs(bike: Bicycle, limit = 4) {
	const preferred = ['Frame', 'Size', 'Fork', 'Groupset', 'Brakes', 'Wheels'];
	const specs = bike.specList ?? [];
	const picked = preferred
		.map((label) => specs.find((spec) => spec.label.trim().toLowerCase() === label.toLowerCase()))
		.filter((spec): spec is SpecItemRecord => Boolean(spec));
	return (picked.length ? picked : specs.slice(0, limit)).slice(0, limit);
}

export async function getBicycles(): Promise<Bicycle[]> {
	const [records, standard] = await Promise.all([
		sanityClient.fetch<SanityBicycleRecord[]>(BICYCLES_QUERY),
		sanityClient.fetch<InspectionStandardRecord | null>(INSPECTION_AREAS_QUERY),
	]);
	const areaOrder = new Map(
		(standard?.areas ?? []).map((weightedArea, index) => [weightedArea.area?.key ?? '', index]),
	);
	const areaMaxima = new Map(
		(standard?.areas ?? []).map((weightedArea) => [weightedArea.area?.key ?? '', weightedArea.maxPoints]),
	);

	return records
		.map((record) => {
			const bike = applyLocalPreviewScores(record);
			const checks = bike.inspectionScores
				.map((entry) => {
					const saved = (entry.checkpoints ?? [])
						.filter((item): item is InspectionCheckpointRecord => Boolean(item?.label))
						.map((item) => ({
							key: item.checkpointKey ?? item.label,
							label: item.label,
							maxPoints: item.maxPoints ?? 5,
							score: item.status === 'not_applicable' ? 0 : (item.score ?? 0),
							status: (item.status ?? 'not_inspected') as 'not_inspected' | 'inspected' | 'not_applicable',
							remarks: item.remarks,
							naReason: item.naReason,
						}));

					// Older bikes store only area-level points; show the canonical
					// checkpoints as unscored placeholders until the mechanic scores them in CMS.
					const checkpoints = saved.length > 0
						? saved
						: (CHECKPOINT_TEMPLATE[entry.area?.key ?? ''] ?? []).map((item) => ({
								key: item.key,
								label: item.label,
								maxPoints: 5,
								score: 0,
								status: 'not_inspected' as const,
								remarks: undefined,
								naReason: undefined,
							}));

					const hasCheckpointScores = checkpoints.some((item) => item.status !== 'not_inspected');
					const score = hasCheckpointScores
						? checkpoints.reduce((total, item) => total + item.score, 0)
						: entry.points;
					const max = hasCheckpointScores
						? checkpoints.reduce((total, item) => total + (item.status === 'not_applicable' ? 0 : item.maxPoints), 0)
						: (areaMaxima.get(entry.area?.key ?? '') ?? 0);

					return {
						key: entry.area?.key,
						name: entry.area?.title ?? 'Inspection area',
						max,
						score,
						notes: entry.notes,
						criteria: entry.area?.criteria ?? [],
						checkpoints,
						inspectedCount: checkpoints.filter((item) => item.status === 'inspected').length,
						checkpointCount: checkpoints.length,
					};
				})
				.sort((left, right) => (areaOrder.get(left.key) ?? 999) - (areaOrder.get(right.key) ?? 999));

			const totalCheckpointCount = checks.reduce((total, check) => total + check.checkpointCount, 0);
			const inspectedCheckpointCount = checks.reduce((total, check) => total + check.inspectedCount, 0);

			return {
				...bike,
				isRentable: bike.isRentable ?? true,
				checks,
				score: checks.reduce((total, check) => total + check.score, 0),
				inspectedCheckpointCount,
				totalCheckpointCount,
				newBikePriceLabel: bike.newBikePrice == null ? undefined : formatPrice(bike.newBikePrice),
				priceLabel: formatPrice(bike.price),
			};
		})
		.sort(compareBicycles);
}