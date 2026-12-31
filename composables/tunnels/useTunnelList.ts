import { formatTimeAgo, formatTimeAgoIntl, useDocumentVisibility, useIntervalFn, useNow } from '@vueuse/core';
import type { TunnelRow } from '~/components/tunnels/TunnelActions.vue';
import type { Tunnel } from '~/types';
import { hasWebTunnel, type WebTunnel } from '~/utils/direct';
import type { Door } from '~/utils/doors';
import { intlLocale, language, t } from '~/utils/i18n';
import { isOpenToAny } from '~/utils/tunnelActivity';
import { emptyPart, loadPart, type TunnelPart } from '~/utils/tunnelList';

const REFRESH_MS = 20_000;

const BADGES: Record<string, { label: string; class: string }> = {
	ssh: { label: 'SSH', class: 'bg-app-blue-bg text-app-blue' },
	rdp: { label: 'RDP', class: 'bg-app-purple-bg text-app-purple' },
	vnc: { label: 'VNC', class: 'bg-app-warn-bg text-app-warn' },
	realvnc: { label: 'RealVNC', class: 'bg-app-warn-bg text-app-warn' }, // i18n-ignore
	http: { label: 'HTTP', class: 'bg-app-ok-bg text-app-ok' },
	https: { label: 'HTTPS', class: 'bg-app-ok-bg text-app-ok' },
};

const formatMinutes = (minutes: number) => {
	if (minutes < 60) return t('{n} min', { n: minutes });
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	return m ? t('{h} h {m} min', { h, m }) : t('{h} h', { h });
};

/** When a tunnel closes: as a sentence (`text`), and as a part of one after a comma (`inline`). */
const closesInfo = (tunnel: Tunnel, now: Date): { text: string; inline: string; never: boolean } => {
	const idle = tunnel.idle_timeout_minutes > 0 ? formatMinutes(tunnel.idle_timeout_minutes) : '';
	let time = '';
	if (tunnel.auto_close > 0) {
		// auto_close is a Go duration (nanoseconds) counted from creation.
		const closeAt = new Date(tunnel.created_at).getTime() + tunnel.auto_close / 1e6;
		time = formatMinutes(Math.max(0, Math.round((closeAt - now.getTime()) / 60000)));
	}
	if (idle && time) return { text: t('Closes after {idle} idle · in {time}', { idle, time }), inline: t('closes after {idle} idle · in {time}', { idle, time }), never: false };
	if (idle) return { text: t('Closes after {time} idle', { time: idle }), inline: t('closes after {time} idle', { time: idle }), never: false };
	if (time) return { text: t('Closes in {time}', { time }), inline: t('closes in {time}', { time }), never: false };
	return { text: t('Never closes'), inline: t('never closes'), never: true };
};

/** "5 minutes ago", in the language of the page. */
const timeAgo = (date: Date, now: Date): string =>
	(language() === 'en' ? formatTimeAgo(date, {}, now) : formatTimeAgoIntl(date, { locale: intlLocale(), insertSpace: false }, now));

/** When and by whom a tunnel was opened: after "Opened" (`opened`), and on its own (`createdAgo`). */
const opened = (owner: string | undefined, time: string) => ({
	opened: owner ? t('Opened by {owner} · {time}', { owner, time }) : t('Opened {time}', { time }),
	createdAgo: owner ? t('by {owner} · {time}', { owner, time }) : time,
});

/**
 * The tunnels of all kinds, of the organization or of one device (`only`), each loaded on its own and kept up to date
 * while the page is looked at.
 */
export const useTunnelList = (only?: { id: string; name: string }) => {
	const { $api } = useNuxtApp();

	const device = ref<TunnelPart<Tunnel>>(emptyPart()) as Ref<TunnelPart<Tunnel>>;
	const between = ref<TunnelPart<Door>>(emptyPart()) as Ref<TunnelPart<Door>>;
	const web = ref<TunnelPart<WebTunnel>>(emptyPart()) as Ref<TunnelPart<WebTunnel>>;
	const names = ref<Record<string, string>>(only ? { [only.id]: only.name } : {});

	const listDeviceTunnels = async (): Promise<Tunnel[]> => {
		if (only) return ((await $api.clients.tunnels(only.id))?.tunnels ?? []).map(tunnel => ({ ...tunnel, client_id: only.id }));
		const tunnels = await $api.tunnels.index() ?? [];
		const unknown = [...new Set(tunnels.map(tunnel => tunnel.client_id))].filter(id => !names.value[id]);
		if (unknown.length) {
			try {
				const answer = await $api.clients.getClientsName(unknown);
				names.value = { ...names.value, ...Object.fromEntries(answer.data.map(c => [c.id, c.name])) };
			}
			catch {
				// The list shows IDs for now.
			}
		}
		return tunnels;
	};

	let deviceSeq = 0;
	const loadDevice = async () => {
		const mine = ++deviceSeq;
		const part = await loadPart('device', listDeviceTunnels, device.value.items);
		if (mine === deviceSeq) device.value = part;
	};
	let betweenSeq = 0;
	const loadBetween = async () => {
		const mine = ++betweenSeq;
		const part = await loadPart('between', () => $api.doors.list(only?.id), between.value.items);
		if (mine === betweenSeq) between.value = part;
	};

	const { directConnections } = useCapabilities();
	let webSeq = 0;
	const loadWeb = async () => {
		const mine = ++webSeq;
		const part = directConnections.value
			? await loadPart('web', async () => (only ? [await $api.direct.get(only.id)] : await $api.direct.list()).filter(hasWebTunnel), web.value.items)
			: { state: 'absent' as const, items: [], error: '' };
		if (mine === webSeq) web.value = part;
	};
	// The server's status may come after the first load.
	watch(directConnections, loadWeb);

	const loading = ref(false);
	const load = async () => {
		loading.value = true;
		await Promise.all([loadDevice(), loadBetween(), loadWeb()]);
		loading.value = false;
	};

	const visibility = useDocumentVisibility();
	useIntervalFn(() => {
		if (visibility.value !== 'visible' || loading.value) return;
		void loadDevice();
		// A kind that isn't there doesn't come back by itself.
		if (between.value.state === 'ready' || between.value.state === 'failed') void loadBetween();
		if (web.value.state === 'ready' || web.value.state === 'failed') void loadWeb();
	}, REFRESH_MS);
	void load();

	// VueUse 15 dropped useNow's interval option; without a scheduler it ticks every animation frame.
	const now = useNow({ scheduler: cb => useIntervalFn(cb, 30_000) });
	const deviceRows = computed<TunnelRow[]>(() => device.value.items.map((tunnel) => {
		const scheme = (tunnel.scheme || '').toLowerCase();
		const local = !tunnel.rhost || ['127.0.0.1', 'localhost', '::1'].includes(tunnel.rhost);
		const owner = (tunnel as Tunnel & { owner?: string }).owner;
		return {
			...tunnel,
			client_name: names.value[tunnel.client_id] || tunnel.client_id,
			badge: BADGES[scheme] ?? { label: (tunnel.scheme || tunnel.protocol || 'TCP').toUpperCase(), class: 'bg-app-chip text-app-text-2' },
			destination: local ? `${tunnel.rport}` : `${tunnel.rhost}:${tunnel.rport}`,
			openToAll: isOpenToAny(tunnel.acl),
			closes: closesInfo(tunnel, now.value),
			...opened(owner, timeAgo(new Date(tunnel.created_at), now.value)),
			isWeb: scheme === 'http' || scheme === 'https' || !!tunnel.tunnel_url || tunnel.http_proxy,
			isRdp: scheme === 'rdp',
			isSsh: scheme === 'ssh',
		};
	}));

	return { device, between, web, deviceRows, loading, load, loadDevice };
};
