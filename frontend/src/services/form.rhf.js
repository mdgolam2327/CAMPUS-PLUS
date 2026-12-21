import { useForm } from 'react-hook-form'
export function useBudgetForm(budget) {
  const { register, handleSubmit } = useForm({ defaultValues: { budget } })
  return {
    input: register('budget', { valueAsNumber: true }),
    submit: (handler) => handleSubmit((data) => handler(data.budget)),
  }
}
