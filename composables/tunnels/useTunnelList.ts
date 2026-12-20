import { formatTimeAgo, useDocumentVisibility, useIntervalFn, useNow } from '@vueuse/core';
import type { TunnelRow } from '~/components/tunnels/TunnelActions.vue';
import type { Tunnel } from '~/types';
import type { Door } from '~/utils/doors';
import { isOpenToAny } from '~/utils/tunnelActivity';
import { emptyPart, loadPart, type TunnelPart } from '~/utils/tunnelList';

const REFRESH_MS = 20_000;

const BADGES: Record<string, { label: string; class: string }> = {
	ssh: { label: 'SSH', class: 'bg-app-blue-bg text-app-blue' },
	rdp: { label: 'RDP', class: 'bg-app-purple-bg text-app-purple' },
	vnc: { label: 'VNC', class: 'bg-app-warn-bg text-app-warn' },
	realvnc: { label: 'RealVNC', class: 'bg-app-warn-bg text-app-warn' },
	http: { label: 'HTTP', class: 'bg-app-ok-bg text-app-ok' },
	https: { label: 'HTTPS', class: 'bg-app-ok-bg text-app-ok' },
};

const formatMinutes = (minutes: number) => {
	if (minutes < 60) return `${minutes} min`;
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	return m ? `${h} h ${m} min` : `${h} h`;
};

const closesInfo = (tunnel: Tunnel, now: Date) => {
	const parts: string[] = [];
	if (tunnel.idle_timeout_minutes > 0) parts.push(`after ${formatMinutes(tunnel.idle_timeout_minutes)} idle`);
	if (tunnel.auto_close > 0) {
		// auto_close is a Go duration (nanoseconds) counted from creation.
		const closeAt = new Date(tunnel.created_at).getTime() + tunnel.auto_close / 1e6;
		parts.push(`in ${formatMinutes(Math.max(0, Math.round((closeAt - now.getTime()) / 60000)))}`);
	}
	return parts.length ? { label: parts.join(' · '), never: false } : { label: 'Never', never: true };
};

/**
 * The tunnels of both kinds, of the organization or of one device (`only`), each loaded on its own and kept up to date
 * while the page is looked at.
 */
export const useTunnelList = (only?: { id: string; name: string }) => {
	const { $api } = useNuxtApp();

	const device = ref<TunnelPart<Tunnel>>(emptyPart()) as Ref<TunnelPart<Tunnel>>;
	const between = ref<TunnelPart<Door>>(emptyPart()) as Ref<TunnelPart<Door>>;
	const names = ref<Record<string, string>>(only ? { [only.id]: only.name } : {});

	const listDeviceTunnels = async (): Promise<Tunnel[]> => {
		if (only) return ((await $api.clients.tunnels(only.id))?.tunnels ?? []).map(t => ({ ...t, client_id: only.id }));
		const tunnels = await $api.tunnels.index() ?? [];
		const unknown = [...new Set(tunnels.map(t => t.client_id))].filter(id => !names.value[id]);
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

	const loading = ref(false);
	const load = async () => {
		loading.value = true;
		await Promise.all([loadDevice(), loadBetween()]);
		loading.value = false;
	};

	const visibility = useDocumentVisibility();
	useIntervalFn(() => {
		if (visibility.value !== 'visible' || loading.value) return;
		void loadDevice();
		// A kind that isn't there doesn't come back by itself.
		if (between.value.state === 'ready' || between.value.state === 'failed') void loadBetween();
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
			createdAgo: [owner ? `by ${owner}` : '', formatTimeAgo(new Date(tunnel.created_at), {}, now.value)].filter(Boolean).join(' · '),
			isWeb: scheme === 'http' || scheme === 'https' || !!tunnel.tunnel_url || tunnel.http_proxy,
			isRdp: scheme === 'rdp',
			isSsh: scheme === 'ssh',
		};
	}));

	return { device, between, deviceRows, loading, load, loadDevice };
};
