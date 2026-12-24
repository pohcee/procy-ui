<template>
	<div class="flex flex-col gap-4">
		<template v-if="props.readonly">
			<p
				v-if="!draft.code"
				class="text-sm text-app-text-3"
			>
				{{ t('Not implemented for {os}.', { os: label }) }}
			</p>
			<template v-else>
				<pre
					class="max-h-[300px] min-h-[120px] overflow-auto rounded-xl border border-app-border bg-[#0F151D] p-3.5 font-mono text-[13px] leading-[22px] text-[#E6EBF2]"
					tabindex="0"
					:aria-label="t('{os} code (read-only)', { os: label })"
				>{{ draft.code }}</pre>
				<p class="text-xs text-app-text-3">
					{{ summary }}
				</p>
			</template>
		</template>
		<template v-else>
			<RunEditor
				v-model:code="draft.code"
				v-model:kind="draft.kind"
				:detected-kind="detectedKind"
				compact
				@insert="emit('insert')"
			/>
			<p
				v-if="!draft.code"
				class="text-xs text-app-text-3"
			>
				{{ t('Leave this tab empty if the entry doesn’t apply to {os}.', { os: label }) }}
			</p>
			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<OpField
					:label="t('Working directory')"
					:for-id="`${uid}-cwd`"
				>
					<OpInput
						:id="`${uid}-cwd`"
						v-model="draft.cwd"
						mono
					/>
				</OpField>
				<CustomThemedSelect
					:id="`${uid}-interpreter`"
					v-model="draft.interpreter"
					:label="t('Interpreter')"
					:placeholder="t('Select…')"
					:options="interpreterOptionsWith(draft.interpreter)"
				/>
			</div>
			<div class="grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
				<OpField
					:label="t('Timeout (seconds)')"
					:for-id="`${uid}-timeout`"
				>
					<OpInput
						:id="`${uid}-timeout`"
						v-model="draft.timeoutSec"
						type="number"
						min="1"
					/>
				</OpField>
				<OpCheckbox
					v-model="draft.isSudo"
					class="sm:pb-1.5"
				>
					{{ t('Use sudo') }} <span class="text-app-text-3">{{ t('(Unix only)') }}</span>
				</OpCheckbox>
			</div>
			<div v-if="draft.code">
				<AppButton
					variant="ghost"
					size="sm"
					@click="emit('remove')"
				>
					<Trash2
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ t('Remove this OS') }}
				</AppButton>
			</div>
		</template>
	</div>
</template>

<script setup lang="ts">
import { Trash2 } from 'lucide-vue-next';
import OpField from '~/components/operate/OpField.vue';
import OpInput from '~/components/operate/OpInput.vue';
import OpCheckbox from '~/components/operate/OpCheckbox.vue';
import RunEditor from '~/components/run/RunEditor.vue';
import type { OsDraft } from '~/components/library/entryDraft';
import { t, tc } from '~/utils/i18n';
import { interpreterOptionsWith, normalizeInterpreter } from '~/utils/interpreter';
import { detectRunKind } from '~/utils/runKind';

const props = defineProps<{
	/** The OS name shown to people (Linux, Windows, macOS). */
	label: string;
	readonly?: boolean;
}>();

const emit = defineEmits<{
	(e: 'insert' | 'remove'): void;
}>();

const draft = defineModel<OsDraft>({ required: true });
const uid = useId();

const kindLabel = (kind: string) => {
	if (kind === 'script') return tc('run as', 'script');
	if (kind === 'command') return tc('run as', 'command');
	return kind === 'auto' ? tc('run as', 'auto') : kind;
};
// The read-only line, character for character as it always read in English (spaces before , and ; included).
const summary = computed(() => {
	const d = draft.value;
	let text = t('Runs as {kind}', { kind: kindLabel(d.kind) });
	if (d.interpreter && d.interpreter !== 'default') text += ` ${t('with {interpreter}', { interpreter: d.interpreter })}`;
	if (d.isSudo) text += ` , ${t('with sudo')} `;
	text += `; ${t('timeout {n}s', { n: String(d.timeoutSec) })}`;
	if (d.cwd) text += ` ; ${t('in {dir}', { dir: d.cwd })}`;
	return `${text}.`;
});
const detectedKind = computed(() => detectRunKind(draft.value.code, normalizeInterpreter(draft.value.interpreter)));
</script>
