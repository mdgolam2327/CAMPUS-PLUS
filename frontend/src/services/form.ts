import type { FormEvent } from 'react'
// Native path for installations where the optional form library is unavailable.
export function useBudgetForm(budget: number) {
  return {
    input: { name: 'budget', defaultValue: budget },
    submit: (handler: (value: number) => void) => (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      handler(Number(new FormData(event.currentTarget).get('budget')))
    },
  }
}
