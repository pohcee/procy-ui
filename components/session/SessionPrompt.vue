<!-- What the device's SSH server asks for, such as a one-time code. Its words are shown as plain text. -->
<template>
	<SessionCard
		:title="`${deviceName} asks`"
		:text="instruction"
	>
		<form
			class="mt-4 flex flex-col gap-3.5"
			@submit.prevent="emit('submit', [...answers])"
		>
			<SessionField
				v-for="(p, i) in prompts"
				:key="i"
				ref="fields"
				v-model="answers[i]!"
				:label="p.text.trim().replace(/:$/, '') || 'Answer'"
				:secret="!p.echo"
			/>
			<div class="flex gap-2.5">
				<AppButton
					variant="secondary"
					@click="emit('cancel')"
				>
					Cancel
				</AppButton>
				<AppButton
					type="submit"
					class="flex-1"
				>
					Continue
				</AppButton>
			</div>
		</form>
	</SessionCard>
</template>

<script setup lang="ts">
import SessionCard from '~/components/session/SessionCard.vue';
import SessionField from '~/components/session/SessionField.vue';
import type { PromptField } from '~/utils/remoteSessionProtocol';

const props = defineProps<{ deviceName: string; instruction: string; prompts: PromptField[] }>();
const emit = defineEmits<{
	(e: 'submit', answers: string[]): void;
	(e: 'cancel'): void;
}>();

const answers = ref(props.prompts.map(() => ''));
const fields = ref<InstanceType<typeof SessionField>[]>([]);
onMounted(() => fields.value[0]?.focus());
</script>
