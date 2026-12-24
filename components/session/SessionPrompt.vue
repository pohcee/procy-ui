<!-- What the device's SSH server asks for, such as a one-time code. Its words are shown as plain text. -->
<template>
	<SessionCard
		:title="t('{name} asks', { name: deviceName })"
		:text="instruction"
	>
		<form
			class="mt-4 flex flex-col gap-3.5"
			@submit.prevent="emit('submit', [...answers])"
		>
			<p
				v-if="retry"
				role="alert"
				class="text-sm font-medium text-app-text"
			>
				{{ t('That wasn’t accepted. Try again.') }}
			</p>
			<div
				v-for="(p, i) in fields"
				:key="i"
			>
				<p
					v-if="p.before"
					class="mb-2.5 max-h-52 overflow-y-auto whitespace-pre-line break-words text-sm leading-relaxed text-app-text-2"
				>
					{{ p.before }}
				</p>
				<SessionField
					ref="inputs"
					v-model="answers[i]!"
					:label="p.label"
					:secret="!p.echo"
				/>
			</div>
			<div class="flex gap-2.5">
				<AppButton
					variant="secondary"
					@click="emit('cancel')"
				>
					{{ t('Cancel') }}
				</AppButton>
				<AppButton
					type="submit"
					class="flex-1"
				>
					{{ t('Continue') }}
				</AppButton>
			</div>
		</form>
	</SessionCard>
</template>

<script setup lang="ts">
import SessionCard from '~/components/session/SessionCard.vue';
import SessionField from '~/components/session/SessionField.vue';
import type { PromptField } from '~/utils/remoteSessionProtocol';
import { t } from '~/utils/i18n';
import { promptParts } from '~/utils/sessionMessages';

const props = defineProps<{ deviceName: string; instruction: string; prompts: PromptField[]; retry: boolean }>();
const emit = defineEmits<{
	(e: 'submit', answers: string[]): void;
	(e: 'cancel'): void;
}>();

const answers = ref(props.prompts.map(() => ''));
const fields = computed(() => props.prompts.map(p => ({ ...promptParts(p.text), echo: p.echo })));
const inputs = ref<InstanceType<typeof SessionField>[]>([]);
onMounted(() => inputs.value[0]?.focus());
</script>
