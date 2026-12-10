export interface UseCase<TInput, TOutput> {
  ejecutar(entrada: TInput): Promise<TOutput>;
}
