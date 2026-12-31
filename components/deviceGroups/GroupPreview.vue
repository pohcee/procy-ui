<!--
	Which devices a device group's rules match, while they're edited (servers with `device_access`): count, online count,
	the first devices with the values that matched, and the members the change drops. Asks the server, which matches
	exactly as it will after saving; debounced.
-->
<template>
	<section
		class="flex flex-col gap-3 rounded-xl border border-app-border bg-app-surface p-4"
		aria-labelledby="group-preview-title"
	>
		<div class="flex items-center justify-between gap-2">
			<h3
				id="group-preview-title"
				class="text-[15px] font-semibold text-app-text"
			>
				<SectionToggle id="group-preview">
					{{ t('Devices in this group') }}
				</SectionToggle>
			</h3>
			<LoadingSpinner
				v-if="busy"
				class="h-4 w-4"
			/>
		</div>

		<p
			v-if="invalid"
			class="text-[13px] text-app-text-3"
		>
			{{ t('Fix the rules to see which devices they match.') }}
		</p>
		<p
			v-else-if="error"
			role="alert"
			class="rounded-[10px] bg-app-danger-bg p-3 text-[13px] text-app-danger"
		>
			{{ error }}
		</p>
		<template v-else-if="result">
			<p
				aria-live="polite"
				:class="['text-sm', result.total ? 'text-app-text' : 'font-medium text-app-warn']"
			>
				<template v-if="result.total">
					<AppRich :text="tn('{total} device', '{total} devices', result.total)">
						<template #total>
							<strong>{{ result.total }}</strong>
						</template>
					</AppRich>
					{{ ' ' }}<span class="text-app-text-3">· {{ t('{n} online', { n: result.connected }) }}</span>
				</template>
				<template v-else>
					{{ t('No device matches these rules.') }}
				</template>
			</p>

			<div
				v-if="result.leaving?.length"
				role="status"
				class="rounded-[10px] border border-app-warn/40 bg-app-warn-bg/40 p-3 text-[13px] text-app-text-2"
			>
				<p class="font-medium text-app-text">
					{{ tn('{n} device leaves this group: {names}', '{n} devices leave this group: {names}', result.leaving.length, { names: leavingNames }) }}
				</p>
				<p
					v-if="needsApproval"
					class="mt-1"
				>
					{{ t('The group needs approval: they stay held, and still need approval, until an administrator releases them.') }}
				</p>
				<p
					v-else
					class="mt-1"
				>
					{{ t('People allowed only through this group can no longer reach them.') }}
				</p>
			</div>

			<ul
				v-if="result.clients?.length"
				v-list-scroll
				class="flex flex-col divide-y divide-app-border-subtle"
			>
				<li
					v-for="d in result.clients"
					:key="d.id"
					class="flex items-start gap-2 py-2"
				>
					<span
						:class="['mt-1.5 h-2 w-2 shrink-0 rounded-full', d.connection_state === 'connected' ? 'bg-app-ok' : 'bg-app-text-4']"
						aria-hidden="true"
					/>
					<div class="min-w-0 flex-1">
						<NuxtLink
							:to="`/dashboard/${encodeURIComponent(d.id)}`"
							class="block truncate text-sm text-app-text hover:underline"
						>
							{{ d.name || d.id }}
							<span class="sr-only">({{ d.connection_state === 'connected' ? t('online') : t('offline') }})</span>
						</NuxtLink>
						<p
							v-if="matchedText(d)"
							class="truncate text-xs text-app-text-3"
							:title="matchedText(d)"
						>
							{{ matchedText(d) }}
						</p>
					</div>
				</li>
			</ul>
			<p
				v-if="result.truncated"
				class="text-[13px] text-app-text-3"
			>
				{{ t('Showing the first {n} of {total}.', { n: result.clients?.length ?? 0, total: result.total }) }}
			</p>
		</template>
	</section>
</template>

<script setup lang="ts">
import SectionToggle from '~/components/app/SectionToggle.vue';
import AppRich from '~/components/app/AppRich.vue';
import LoadingSpinner from '~/components/custom/loading-spinner/LoadingSpinner.vue';
import type { GroupPreview, PreviewDevice } from '~/repository/modules/groupAccess';
import { RULE_LABELS, type RawParams } from '~/utils/clientGroup';
import { t, tn } from '~/utils/i18n';

const props = defineProps<{
	/** The rules to match; null while the form has a problem. */
	params: RawParams | null;
	groupId?: string;
	needsApproval?: boolean;
}>();
const emit = defineEmits<{ (e: 'result', value: GroupPreview | null): void }>();

const { $api } = useNuxtApp();
const result = ref<GroupPreview | null>(null);
const error = ref('');
const busy = ref(false);
const invalid = computed(() => props.params === null);

let timer: ReturnType<typeof setTimeout> | undefined;
let controller: AbortController | null = null;
let seq = 0;

const run = async (params: RawParams) => {
	controller?.abort();
	controller = new AbortController();
	const mine = ++seq;
	busy.value = true;
	try {
		// Also for a group without rules: it matches nothing, and the server lists the members that would leave.
		const answer = await $api.groupAccess.preview(params, props.groupId, { signal: controller.signal });
		if (mine !== seq) return;
		result.value = answer;
		error.value = '';
		emit('result', answer);
	}
	catch (e) {
		if (mine !== seq || (e as Error)?.name === 'AbortError') return;
		result.value = null;
		error.value = apiErrorMessage(e);
		emit('result', null);
	}
	finally {
		if (mine === seq) busy.value = false;
	}
};

watch(() => [JSON.stringify(props.params), props.groupId], () => {
	clearTimeout(timer);
	// What was shown is for other rules now: drop any answer still on its way, and tell the page nothing is known.
	controller?.abort();
	seq++;
	busy.value = false;
	emit('result', null);
	if (!props.params) return;
	const params = props.params;
	timer = setTimeout(() => run(params), 400);
}, { immediate: true });
onBeforeUnmount(() => {
	clearTimeout(timer);
	controller?.abort();
});

const leavingNames = computed(() => {
	const names = (result.value?.leaving ?? []).map(d => d.name || d.id);
	return names.length > 8 ? tn('{names} and {n} more', '{names} and {n} more', names.length - 8, { names: names.slice(0, 8).join(', ') }) : names.join(', ');
});

const ruleName = (rule: string, key: string) => (rule === 'label' ? t('label {key}', { key }) : ((RULE_LABELS as Record<string, string>)[rule] ?? rule));
/** The values that put the device in the group, e.g. "Tag: ci · OS family: linux". */
const matchedText = (d: PreviewDevice) => (d.rules ?? [])
	.filter(r => r.matched && r.matched_values?.length && r.rule !== 'client_id')
	.map(r => t('{rule}: {values}', { rule: ruleName(r.rule, r.key), values: r.matched_values!.join(', ') }))
	.join(' · ');
</script>
