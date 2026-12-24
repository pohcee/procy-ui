<template>
	<!-- Any other folder of the device, or a shared drive that isn't saved. -->
	<SourceCard
		:title="t('Another folder')"
		:description="t('Type which one.')"
		:mono="false"
		:active="active"
	>
		<form
			:id="`${uid}-form`"
			class="st-field"
			novalidate
			@submit.prevent="submit"
		>
			<label
				class="sr-only"
				:for="`${uid}-path`"
			>{{ t('Folder or shared drive') }}</label>
			<input
				:id="`${uid}-path`"
				ref="input"
				v-model="typed"
				:class="['st-ctl font-mono', { 'st-invalid': problem }]"
				type="text"
				:placeholder="windows ? 'C:\\Data' : '/var/www'"
				autocomplete="off"
				autocapitalize="none"
				spellcheck="false"
				:aria-invalid="!!problem || undefined"
				:aria-describedby="`${uid}-help`"
				@input="problem = ''"
			>
			<span
				:id="`${uid}-help`"
				:class="problem ? 'st-error' : 'st-help'"
				:role="problem ? 'alert' : undefined"
			>{{ problem || t('Or a shared drive, such as \\\\nas\\projects.') }}</span>
		</form>
		<template #action>
			<AppButton
				type="submit"
				:form="`${uid}-form`"
				variant="secondary"
			>
				<Laptop
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('Map as drive') }}
			</AppButton>
		</template>
	</SourceCard>
</template>

<script setup lang="ts">
import { t } from '~/utils/i18n';
import { Laptop } from 'lucide-vue-next';
import SourceCard from '~/components/drives/SourceCard.vue';
import { parseSource, type DriveSource } from '~/utils/drives';

const props = defineProps<{ windows: boolean; active: boolean }>();
const emit = defineEmits<{ (e: 'map', source: DriveSource): void }>();

const uid = useId();
const typed = ref('');
const problem = ref('');
const input = ref<HTMLInputElement | null>(null);

const submit = () => {
	const source = parseSource(typed.value, props.windows);
	if ('problem' in source) {
		problem.value = source.problem;
		input.value?.focus();
		return;
	}
	emit('map', source);
};
</script>
