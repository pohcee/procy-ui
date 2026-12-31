<template>
	<!--
		The way of a connection, and what is encrypted on each part: side by side on wide screens, one below the other
		elsewhere. Procy's claim about tunnels between devices is only ever shown with both ends (here, and in words for screen readers).
	-->
	<ol class="flex flex-col xl:flex-row xl:items-stretch">
		<template
			v-for="(node, i) in nodes"
			:key="node.key"
		>
			<li class="flex min-w-0 items-center gap-3 rounded-[10px] border border-app-border bg-app-surface-2 px-3 py-2.5 xl:flex-1 xl:flex-col xl:justify-center xl:gap-1.5 xl:px-2 xl:text-center">
				<component
					:is="node.icon"
					class="h-5 w-5 shrink-0 text-app-text-3"
					aria-hidden="true"
				/>
				<div class="min-w-0">
					<p :class="['text-[13px] font-semibold text-app-text [overflow-wrap:anywhere]', node.mono ? 'font-mono xl:text-xs' : '']">
						{{ node.title }}<template v-if="node.port">
							<wbr>{{ node.port }}
						</template>
					</p>
					<p class="text-xs text-app-text-3 [overflow-wrap:anywhere]">
						{{ node.sub }}
					</p>
				</div>
			</li>
			<li
				v-if="links[i]"
				class="flex items-center gap-3 pl-[21px] xl:w-[104px] xl:shrink-0 xl:flex-col xl:justify-center xl:gap-1.5 xl:px-1.5"
			>
				<span
					:class="[
						'h-9 w-0 shrink-0 xl:h-0 xl:w-full',
						links[i]!.encrypted
							? 'border-l-4 border-double border-app-ok xl:border-l-0 xl:border-t-4'
							: 'border-l-2 border-dashed border-app-text-4 xl:border-l-0 xl:border-t-2',
					]"
					aria-hidden="true"
				/>
				<span
					:class="[
						'min-w-0 text-xs font-medium [overflow-wrap:anywhere] xl:text-center',
						links[i]!.encrypted ? 'text-app-ok' : 'text-app-text-2',
					]"
				>
					<Lock
						v-if="links[i]!.encrypted"
						class="mr-0.5 inline h-3 w-3 align-[-1px]"
						aria-hidden="true"
					/>
					{{ links[i]!.text }}
				</span>
			</li>
		</template>
	</ol>
</template>

<script setup lang="ts">
import { Cloud, Cpu, Lock, LogIn, LogOut, Server } from 'lucide-vue-next';
import { devicesOf, doorPath, type Door, type DoorRole } from '~/utils/doors';
import { t } from '~/utils/i18n';

const props = defineProps<{ door: Door }>();

/** The entry or the exit devices: one, or several in their order. */
const ends = (role: DoorRole, icon: typeof LogIn) => {
	const names = devicesOf(props.door, role).map(x => x.name);
	const one = names.length < 2;
	return {
		key: role, icon, mono: true,
		title: one ? (role === 'entry' ? props.door.entryName : props.door.exitName) : names.join(', '),
		sub: one
			? (role === 'entry' ? t('Entry device') : t('Exit device'))
			: role === 'entry' ? t('{n} entry devices', { n: names.length }) : t('{n} exit devices, in this order', { n: names.length }),
	};
};

const path = computed(() => doorPath(props.door));
const nodes = computed(() => [
	{
		key: 'from', icon: Cpu, mono: false,
		title: path.value.local ? t('Program on the entry device') : t('Machine on the network'),
		sub: t('Connects to {address}', { address: props.door.listen }),
	},
	ends('entry', LogIn),
	...(props.door.path === 'direct'
		? []
		: [{
				key: 'procy', icon: Cloud, mono: false, title: 'Procy',
				sub: props.door.path === 'direct_first' ? t('Relays the encrypted traffic only when there is no direct way') : t('Relays the encrypted traffic'),
			}]),
	ends('exit', LogOut),
	{ key: 'target', icon: Server, mono: true, title: props.door.target.replace(/:\d+$/, ''), port: props.door.target.match(/:\d+$/)?.[0], sub: t('Target') },
]);
const links = computed(() => [
	{ encrypted: false, text: path.value.before },
	...(props.door.path === 'direct'
		? [{ encrypted: true, text: t('Encrypted and direct, device to device') }]
		: [{ encrypted: true, text: t('Encrypted, device to device') }, { encrypted: true, text: t('Encrypted, device to device') }]),
	{ encrypted: false, text: path.value.after },
]);
</script>
