import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import configureStore from 'redux-mock-store';
import thunk from 'redux-thunk';
import LoginForm from '../LoginForm';
import { login, clearError } from '../../../store/authSlice';

// Mock the auth slice
jest.mock('../../../store/authSlice', () => ({
  login: jest.fn(),
  clearError: jest.fn()
}));

// Mock react-router-dom
const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate
}));

const mockStore = configureStore([thunk]);

const renderWithProviders = (component, initialState = {}) => {
  const store = mockStore({
    auth: {
      isLoading: false,
      error: null,
      user: null,
      ...initialState
    }
  });

  return {
    ...render(
      <Provider store={store}>
        <BrowserRouter>
          {component}
        </BrowserRouter>
      </Provider>
    ),
    store
  };
};

describe('LoginForm', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockNavigate.mockClear();
  });

  it('renders login form correctly', () => {
    renderWithProviders(<LoginForm />);

    expect(screen.getByText('Sign in to your account')).toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByText("Don't have an account?")).toBeInTheDocument();
  });

  it('updates form data when typing', () => {
    renderWithProviders(<LoginForm />);

    const emailInput = screen.getByLabelText(/email address/i);
    const passwordInput = screen.getByLabelText(/password/i);

    fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'password123' } });

    expect(emailInput.value).toBe('test@example.com');
    expect(passwordInput.value).toBe('password123');
  });

  it('submits form with correct data', async () => {
    login.mockResolvedValue({ type: 'auth/login/fulfilled' });

    renderWithProviders(<LoginForm />);

    const emailInput = screen.getByLabelText(/email address/i);
    const passwordInput = screen.getByLabelText(/password/i);
    const submitButton = screen.getByRole('button', { name: /sign in/i });

    fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'password123' } });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(login).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123'
      });
      expect(clearError).toHaveBeenCalled();
    });
  });

  it('navigates to dashboard on successful login', async () => {
    login.mockResolvedValue({ type: 'auth/login/fulfilled' });

    renderWithProviders(<LoginForm />);

    const emailInput = screen.getByLabelText(/email address/i);
    const passwordInput = screen.getByLabelText(/password/i);
    const submitButton = screen.getByRole('button', { name: /sign in/i });

    fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'password123' } });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/dashboard');
    });
  });

  it('displays loading state during submission', () => {
    const { store } = renderWithProviders(<LoginForm />, { isLoading: true });

    expect(screen.getByRole('button', { name: /signing in/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /signing in/i })).toBeDisabled();
  });

  it('displays error message when login fails', () => {
    renderWithProviders(<LoginForm />, {
      error: { error: { message: 'Invalid credentials' } }
    });

    expect(screen.getByText('Invalid credentials')).toBeInTheDocument();
  });

  it('clears error on form submission', async () => {
    renderWithProviders(<LoginForm />, {
      error: { error: { message: 'Previous error' } }
    });

    const submitButton = screen.getByRole('button', { name: /sign in/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(clearError).toHaveBeenCalled();
    });
  });

  it('navigates to register page when sign up link is clicked', () => {
    renderWithProviders(<LoginForm />);

    const signUpLink = screen.getByRole('button', { name: /sign up/i });
    fireEvent.click(signUpLink);

    expect(mockNavigate).toHaveBeenCalledWith('/register');
  });

  it('prevents form submission with empty fields', async () => {
    renderWithProviders(<LoginForm />);

    const submitButton = screen.getByRole('button', { name: /sign in/i });
    fireEvent.click(submitButton);

    // Form should not submit due to HTML5 validation
    expect(login).not.toHaveBeenCalled();
  });

  it('handles login rejection gracefully', async () => {
    const errorMessage = 'Invalid email or password';
    login.mockRejectedValue(new Error(errorMessage));

    renderWithProviders(<LoginForm />);

    const emailInput = screen.getByLabelText(/email address/i);
    const passwordInput = screen.getByLabelText(/password/i);
    const submitButton = screen.getByRole('button', { name: /sign in/i });

    fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'password123' } });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(login).toHaveBeenCalled();
    });

    // Error should be handled by the slice, not cause navigation
    expect(mockNavigate).not.toHaveBeenCalledWith('/dashboard');
  });

  it('maintains form state after failed submission', async () => {
    login.mockRejectedValue(new Error('Login failed'));

    renderWithProviders(<LoginForm />);

    const emailInput = screen.getByLabelText(/email address/i);
    const passwordInput = screen.getByLabelText(/password/i);

    fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'password123' } });

    const submitButton = screen.getByRole('button', { name: /sign in/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(login).toHaveBeenCalled();
    });

    // Form values should still be there
    expect(emailInput.value).toBe('test@example.com');
    expect(passwordInput.value).toBe('password123');
  });

  it('has proper accessibility attributes', () => {
    renderWithProviders(<LoginForm />);

    const emailInput = screen.getByLabelText(/email address/i);
    const passwordInput = screen.getByLabelText(/password/i);

    expect(emailInput).toHaveAttribute('type', 'email');
    expect(emailInput).toHaveAttribute('required');
    expect(passwordInput).toHaveAttribute('type', 'password');
    expect(passwordInput).toHaveAttribute('required');
  });

  it('applies correct CSS classes', () => {
    renderWithProviders(<LoginForm />);

    const form = screen.getByRole('form');
    expect(form).toHaveClass('mt-8', 'space-y-6');

    const emailInput = screen.getByLabelText(/email address/i);
    expect(emailInput).toHaveClass('appearance-none', 'rounded-none', 'relative', 'block', 'w-full');
  });
});