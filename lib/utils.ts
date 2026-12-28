import { format } from "date-fns"
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Now, with the time zone: the server does not know which day it is where someone is. */
export const localTime = () => format(new Date(), "yyyy-MM-dd'T'HH:mm:ssXXX")
