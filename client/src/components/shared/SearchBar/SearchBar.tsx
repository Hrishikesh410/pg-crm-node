import React from 'react';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui';

export interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  inputClassName?: string;
  iconClassName?: string;
}

export function SearchBar({
  value,
  onChange,
  placeholder = 'Search...',
  ariaLabel,
  className = 'flex-1 min-w-[200px] max-w-sm',
  inputClassName = '',
  iconClassName = 'h-4 w-4',
}: SearchBarProps) {
  return (
    <Input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={ariaLabel ?? placeholder}
      containerClassName={className}
      className={inputClassName}
      leftIcon={<Search className={iconClassName} />}
    />
  );
}
