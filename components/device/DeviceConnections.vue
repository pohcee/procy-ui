<!--
	What a device accepts (its [connections] settings in rport.conf), and the way in that still works. Nothing for a
	device that reported nothing: an older client accepts everything.
-->
<template>
	<div
		v-if="accepts"
		class="flex flex-col"
	>
		<h3 class="mb-1 mt-[18px] text-[13px] font-semibold text-app-text-3">
			{{ t('Accepts connections from') }}
		</h3>
		<div class="flex justify-between gap-3 border-b border-app-border-subtle py-2.5">
			<span class="text-[13px] text-app-text-3">{{ t('The Procy server') }}</span>
			<span :class="['text-[13px] font-medium', accepts.acceptFromServer ? 'text-app-text' : 'text-app-warn']">{{ accepts.acceptFromServer ? t('Yes') : t('No') }}</span>
		</div>
		<div class="flex justify-between gap-3 py-2.5">
			<span class="text-[13px] text-app-text-3">{{ t('People with procy') }}</span>
			<span :class="['text-[13px] font-medium', accepts.acceptPeople ? 'text-app-text' : 'text-app-warn']">{{ accepts.acceptPeople ? t('Yes') : t('No') }}</span>
		</div>
		<div
			v-if="!accepts.acceptFromServer"
			class="flex flex-col gap-2 text-[13px] text-app-text-2"
		>
			<p>{{ refusedText }}</p>
			<CommandLine
				v-if="accepts.acceptPeople && wayIn"
				:command="wayIn"
				:label="t('the procy command for {device}', { device: device.name || device.id })"
			/>
		</div>
		<p
			v-if="!accepts.acceptPeople"
			class="text-[13px] text-app-text-2"
		>
			{{ REFUSES_PEOPLE_TEXT }}
		</p>
	</div>
</template>

<script setup lang="ts">
import { t } from '~/utils/i18n';
import CommandLine from '~/components/drives/CommandLine.vue';
import type { Client } from '~/types';
import { mainSessionKind } from '~/utils/connectSession';
import { deviceConnections, REFUSES_PEOPLE_TEXT, refusesServerText, wayInCommand } from '~/utils/publicPorts';

const props = defineProps<{ device: Client }>();

const accepts = computed(() => deviceConnections(props.device));
const wayInDevice = computed(() => ({ id: props.device.id, name: props.device.name, windows: mainSessionKind(props.device) === 'rdp' }));
const wayIn = computed(() => wayInCommand(wayInDevice.value));
const refusedText = computed(() => refusesServerText(wayInDevice.value));
</script>
