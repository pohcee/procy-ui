<!--
	The organization's public ports setting (GET/PUT /organization/public-ports). Every member sees it; administrators
	change it. Lowering it first shows what closes (PublicPortsConfirm). Hidden on servers without the setting.
-->
<template>
	<AppCard
		v-if="setting"
		:title="t('Public ports')"
		:description="t('Whether tunnels may open a port on the server that anyone on the internet can try to reach.')"
	>
		<div class="flex flex-col gap-3">
			<div
				:key="radioKey"
				role="radiogroup"
				:aria-labelledby="`${uid}-label`"
				class="flex flex-col gap-2"
			>
				<span
					:id="`${uid}-label`"
					class="sr-only"
				>{{ t('Public ports') }}</span>
				<label
					v-for="m in PORTS_MODES"
					:key="m"
					:class="[
						'flex min-h-[44px] items-start gap-3 rounded-[10px] border px-3 py-2.5 transition-colors',
						setting.mode === m ? 'border-app-accent bg-app-accent/5 shadow-[inset_0_0_0_1px_rgb(var(--app-accent))]' : 'border-app-border-strong',
						canChange && !choiceNote(setting, m) && !saving ? 'cursor-pointer hover:bg-app-hover' : 'cursor-default',
						choiceNote(setting, m) ? 'opacity-60' : '',
					]"
				>
					<input
						type="radio"
						:name="`${uid}-mode`"
						:value="m"
						:checked="setting.mode === m"
						:disabled="!canChange || saving || !!choiceNote(setting, m)"
						class="mt-0.5 h-4 w-4 shrink-0 accent-app-accent"
						@change="choose(m)"
					>
					<span class="min-w-0">
						<span class="block text-sm font-medium text-app-text">{{ MODE_TEXT[m].label }}</span>
						<span class="block text-[13px] text-app-text-3">{{ MODE_TEXT[m].line }}</span>
						<span
							v-if="choiceNote(setting, m)"
							class="block text-[13px] text-app-text-3"
						>{{ choiceNote(setting, m) }}</span>
					</span>
				</label>
			</div>

			<p
				v-if="effectiveNote(setting)"
				class="rounded-[10px] bg-app-warn-bg p-3 text-[13px] text-app-warn"
			>
				{{ effectiveNote(setting) }}
			</p>
			<p
				v-if="setting.mode === 'list'"
				class="text-[13px] text-app-text-3"
			>
				{{ t('An IP list allows by address: everyone behind an allowed address, such as an office’s NAT, can connect.') }}
			</p>
			<ul
				v-if="setting.effective === 'off'"
				class="flex list-disc flex-col gap-1 pl-5 text-[13px] text-app-text-3"
			>
				<li
					v-for="note in portsOffNotes()"
					:key="note"
				>
					{{ note }}
				</li>
			</ul>
			<p
				v-else
				class="rounded-[10px] border border-app-border bg-app-surface-2 p-3 text-[13px] text-app-text-2"
			>
				{{ portsHint() }}
				<template v-if="noOpeners">
					{{ noOpenersHint() }}
				</template>
			</p>

			<p class="text-[13px] text-app-text-3">
				<template v-if="!canChange">
					{{ t('Only administrators can change it.') }}
				</template>
				<template v-if="setting.updatedBy && setting.updatedAt">
					{{ t('Changed by {person} {when}.', { person: setting.updatedBy, when: relativeTime(setting.updatedAt) }) }}
				</template>
			</p>
			<p
				v-if="error && !confirmOpen"
				role="alert"
				class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
			>
				{{ error }}
			</p>
		</div>

		<PublicPortsConfirm
			v-model="confirmOpen"
			:to="target"
			:impact="impact"
			:loading="impactLoading"
			:saving="saving"
			:changed="changed"
			:error="error"
			@confirm="save(target, impact?.etag ?? '')"
		/>
	</AppCard>
</template>

<script setup lang="ts">
import PublicPortsConfirm from '~/components/settings/PublicPortsConfirm.vue';
import { usePublicPorts } from '~/composables/usePublicPorts';
import { relativeTime } from '~/components/device/deviceHelpers';
import {
	choiceNote, effectiveNote, ERR_PORTS_CONFIRM, impactOfConflict, lowers, MODE_TEXT, noOpenersHint, portsHint, PORTS_MODES,
	portsOffNotes, portsErrorMessage, type PortsImpact, type PortsMode,
} from '~/utils/publicPorts';
import { apiErrorCode } from '~/utils/billing';
import { t } from '~/utils/i18n';

const props = defineProps<{ isAdmin: boolean }>();

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const ports = usePublicPorts();
const { setting } = ports;
void ports.load();

const uid = useId();
const canChange = computed(() => props.isAdmin);

const saving = ref(false);
const error = ref('');
const confirmOpen = ref(false);
const target = ref<PortsMode>('off');
const impact = ref<PortsImpact | null>(null);
const impactLoading = ref(false);
const changed = ref(false);
// The radios show the stored mode again after a choice that wasn't saved.
const radioKey = ref(0);
watch([confirmOpen, saving], ([open, busy]) => {
	if (!open && !busy) radioKey.value++;
});

// Administrators: whether anyone opened a public port in the last 30 days (the openers of the impact of "Off").
const noOpeners = ref(false);
watch([setting, canChange], async ([s, admin]) => {
	noOpeners.value = false;
	if (!s || !admin || s.effective === 'off') return;
	try {
		noOpeners.value = !(await $api.account.publicPortsImpact('off')).openers.length;
	}
	catch {
		// The hint is the same without it.
	}
}, { immediate: true });

const save = async (mode: PortsMode, confirm?: string) => {
	if (saving.value) return;
	saving.value = true;
	error.value = '';
	try {
		const now = await $api.account.setPublicPorts(mode, confirm);
		if (now) ports.set(now);
		else await ports.refresh();
		confirmOpen.value = false;
		snackbar.add({ type: 'success', text: t('Public ports: {mode}', { mode: MODE_TEXT[mode].label }) });
	}
	catch (e) {
		const fresh = impactOfConflict(e);
		if (fresh) {
			impact.value = fresh;
			changed.value = true;
			confirmOpen.value = true;
		}
		else if (apiErrorCode(e) === ERR_PORTS_CONFIRM) {
			// A conflict without the new list: ask for it.
			changed.value = true;
			await loadImpact(mode);
		}
		else {
			error.value = portsErrorMessage(e) ?? t('Couldn\'t change public ports: {error}', { error: apiErrorMessage(e) });
		}
	}
	finally {
		saving.value = false;
	}
};

const loadImpact = async (mode: PortsMode) => {
	impactLoading.value = true;
	impact.value = null;
	try {
		impact.value = await $api.account.publicPortsImpact(mode);
	}
	catch (e) {
		error.value = portsErrorMessage(e) ?? t('Couldn\'t find what this changes: {error}', { error: apiErrorMessage(e) });
	}
	finally {
		impactLoading.value = false;
	}
};

const choose = (mode: PortsMode) => {
	const s = setting.value;
	if (!s || !canChange.value || mode === s.mode) return;
	error.value = '';
	// Raising needs no confirmation.
	if (!lowers(s.mode, mode)) {
		void save(mode);
		return;
	}
	target.value = mode;
	changed.value = false;
	confirmOpen.value = true;
	void loadImpact(mode);
};
</script>
